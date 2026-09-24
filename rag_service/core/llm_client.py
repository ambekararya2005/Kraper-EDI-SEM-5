"""
Cloud LLM Client

Thin wrapper over the OpenAI-compatible chat API. Provider, base URL, key and
model all come from config.settings, so every caller talks to the same endpoint.
"""

import logging
import threading
import time
from dataclasses import dataclass
from typing import Optional

import httpx
import openai
from openai import OpenAI
from tenacity import before_sleep_log, retry, retry_if_exception, stop_after_attempt, wait_exponential

from config.settings import settings

logger = logging.getLogger(__name__)

LLM_ATTEMPTS = 3
LLM_TIMEOUT = httpx.Timeout(90.0, connect=10.0)

# FastRouter rejects requests that START at the same instant with HTTP 400
# "Operation not allowed" (measured: 4 simultaneous starts -> 4/24 rejected;
# the same 4 workers with starts 0.3s apart -> 0/24). Being a 400 it is not
# retried, so instead request starts are spaced out process-wide. Calls still
# overlap; only their start times are staggered.
MIN_START_INTERVAL = 0.3


class _StartGate:
    """Spaces request start times at least `interval` seconds apart, across threads."""

    def __init__(self, interval):
        self.interval = interval
        self._lock = threading.Lock()
        self._next_at = 0.0

    def wait(self):
        with self._lock:
            now = time.monotonic()
            start_at = max(now, self._next_at)
            self._next_at = start_at + self.interval
        if start_at > now:
            time.sleep(start_at - now)


_start_gate = _StartGate(MIN_START_INTERVAL)


def is_retryable(exc):
    """
    Transient failures only: timeouts / dropped connections (no response at
    all), 429 and 5xx. Any other 4xx is a bad request and fails immediately.
    """
    if isinstance(exc, openai.APIConnectionError):  # includes APITimeoutError
        return True
    if isinstance(exc, openai.APIStatusError):
        return exc.status_code == 429 or exc.status_code >= 500
    return False


@dataclass(frozen=True)
class LLMResult:
    text: str
    prompt_tokens: Optional[int] = None
    completion_tokens: Optional[int] = None


class CloudLLMClient:
    """
    Abstraction layer for the configured LLM provider (FastRouter by default).
    """

    def __init__(self):
        self.provider = settings.LLM_PROVIDER
        self.model_name = settings.MODEL_NAME
        # The SDK's own retries are off: tenacity below is the single retry policy,
        # otherwise the two would multiply (3 x 3 attempts).
        self.client = OpenAI(
            api_key=settings.llm_api_key,
            base_url=settings.llm_base_url,
            max_retries=0,
            timeout=LLM_TIMEOUT,
        )

        logger.info("LLM client initialized: %s (%s) at %s", self.provider, self.model_name, settings.llm_base_url)

    def generate(self, system_prompt, user_prompt, max_tokens=1000, temperature=0.3):
        """Generate text using the configured LLM. Returns just the text; see complete()."""
        return self.complete(system_prompt, user_prompt, max_tokens, temperature).text

    def complete(self, system_prompt, user_prompt, max_tokens=1000, temperature=0.3):
        """
        Generate text using the configured LLM, with token usage

        Args:
            system_prompt (str): System message for conditioning
            user_prompt (str): The actual generation prompt
            max_tokens (int): Maximum tokens to generate
            temperature (float): Sampling temperature (0.0 = deterministic)

        Returns:
            LLMResult: generated text plus prompt/completion token counts
                (None when the provider does not report usage)
        """
        try:
            return self._complete_with_retry(system_prompt, user_prompt, max_tokens, temperature)
        except Exception as e:
            logger.error("LLM API error from %s: %s", self.provider, e)
            raise Exception(f"Failed to generate text from {self.provider}: {str(e)}") from e

    @retry(
        stop=stop_after_attempt(LLM_ATTEMPTS),
        wait=wait_exponential(multiplier=1, min=1, max=8),
        retry=retry_if_exception(is_retryable),
        before_sleep=before_sleep_log(logger, logging.WARNING),
        reraise=True,
    )
    def _complete_with_retry(self, system_prompt, user_prompt, max_tokens, temperature):
        _start_gate.wait()
        logger.info(
            "Calling %s: model=%s max_tokens=%s temperature=%s",
            self.provider, self.model_name, max_tokens, temperature,
        )

        response = self.client.chat.completions.create(
            model=self.model_name,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            max_tokens=max_tokens,
            temperature=temperature,
            top_p=0.9,
            frequency_penalty=0.0,
            presence_penalty=0.0
        )

        generated_text = response.choices[0].message.content

        usage = getattr(response, 'usage', None)
        if usage:
            logger.info(
                "Tokens used: total=%s prompt=%s completion=%s",
                usage.total_tokens,
                usage.prompt_tokens,
                usage.completion_tokens,
            )

        return LLMResult(
            text=generated_text,
            prompt_tokens=getattr(usage, 'prompt_tokens', None),
            completion_tokens=getattr(usage, 'completion_tokens', None),
        )

    def get_provider_info(self):
        """
        Returns information about the current configuration
        """
        return {
            'provider': self.provider,
            'model': self.model_name,
            'base_url': settings.llm_base_url
        }


# Singleton instance (optional, for efficiency)
_llm_client_instance = None

def get_llm_client():
    """
    Returns a singleton instance of the LLM client
    """
    global _llm_client_instance
    if _llm_client_instance is None:
        _llm_client_instance = CloudLLMClient()
    return _llm_client_instance
