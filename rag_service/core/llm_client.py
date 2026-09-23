"""
Cloud LLM Client

Thin wrapper over the OpenAI-compatible chat API. Provider, base URL, key and
model all come from config.settings, so every caller talks to the same endpoint.
"""

import logging
from dataclasses import dataclass
from typing import Optional

from openai import OpenAI

from config.settings import settings

logger = logging.getLogger(__name__)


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
        self.client = OpenAI(api_key=settings.llm_api_key, base_url=settings.llm_base_url)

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

        except Exception as e:
            logger.error("LLM API error from %s: %s", self.provider, e)
            raise Exception(f"Failed to generate text from {self.provider}: {str(e)}")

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
