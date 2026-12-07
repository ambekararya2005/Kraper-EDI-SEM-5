"""
Service configuration.

Every environment variable the service reads is declared here, validated once
at import time, and exposed as `settings`. If anything required is missing or
malformed the process logs a readable list of problems and exits, so a bad
deploy fails at boot instead of on the first request.
"""

import logging
import sys
from pathlib import Path
from typing import Annotated, Literal, Optional

from pydantic import Field, ValidationError, ValidationInfo, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

logger = logging.getLogger(__name__)

SERVICE_DIR = Path(__file__).resolve().parent.parent

# Base URLs for the OpenAI-compatible providers we support. FastRouter is the
# production provider; go.fastrouter.ai/api/v1 is the host that actually
# responds (api.fastrouter.io does not resolve, fastrouter.302.ai returns 404).
PROVIDER_BASE_URLS = {
    'fastrouter': 'https://go.fastrouter.ai/api/v1',
    'groq': 'https://api.groq.com/openai/v1',
}
DEFAULT_MODELS = {
    'fastrouter': 'meta-llama/llama-3.1-8b-instant',
    'groq': 'llama-3.1-8b-instant',
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=SERVICE_DIR / '.env',
        env_file_encoding='utf-8',
        extra='ignore',
        case_sensitive=True,
    )

    # --- LLM ---
    LLM_PROVIDER: Literal['fastrouter', 'groq'] = 'fastrouter'
    MODEL_NAME: Optional[str] = None
    FASTROUTER_API_KEY: Optional[str] = Field(default=None, validate_default=True)
    GROQ_API_KEY: Optional[str] = Field(default=None, validate_default=True)

    # --- Supabase ---
    SUPABASE_URL: str
    SUPABASE_SERVICE_ROLE_KEY: str
    SUPABASE_JWT_ISSUER: Optional[str] = None
    # Only used if the project still signs with the legacy HS256 shared secret
    # (its JWKS endpoint then has no usable keys). See core/auth.py.
    SUPABASE_JWT_SECRET: Optional[str] = None

    # --- Citations ---
    # Contact address sent to OpenAlex and Crossref (User-Agent mailto) so lookups
    # go through their "polite" pools. Optional, but without it OpenAlex
    # throttles bursts with 429s.
    CONTACT_EMAIL: Optional[str] = None
    # OpenAlex API key (free, https://openalex.org). Without it every request
    # draws on a tiny daily budget shared by all users of the same IP.
    OPENALEX_API_KEY: Optional[str] = None

    # --- Retrieval ---
    FAISS_INDEX_PATH: Path = Path('data/faiss_index')
    PDF_DIRECTORY: Path = Path('data/pdfs')
    EMBEDDING_MODEL: str = 'sentence-transformers/all-MiniLM-L6-v2'
    # Where fastembed keeps the ONNX model. Inside the service dir (not /tmp) so a
    # copy downloaded at build time survives into the Render runtime.
    EMBEDDING_CACHE_DIR: Path = Path('data/fastembed_cache')
    TOP_K_RETRIEVAL: int = Field(default=5, ge=1, le=50)
    CHUNK_SIZE: int = Field(default=1000, ge=100)
    CHUNK_OVERLAP: int = Field(default=200, ge=0)

    # --- Plagiarism check ---
    # Paraphrase cross-encoder (ONNX via fastembed, CPU) that double-checks the
    # closest source sentences. 'none' turns it off: the check then relies on
    # embedding similarity + shared key terms only. See core/plagiarism.py.
    PLAGIARISM_CROSS_ENCODER: str = 'cross-encoder/quora-distilroberta-base'
    PLAGIARISM_CROSS_ENCODER_FILE: str = 'onnx/model_quint8_avx2.onnx'

    # --- Similarity check (sentence index, core/corpus_index.py) ---
    # Built by `python core/plagiarism.py build-index`; not committed.
    PLAGIARISM_INDEX_PATH: Path = Path('data/plagiarism_index')
    # A 6-gram found in this many distinct PDFs or more is a common phrase and
    # is ignored by the exact layer.
    PLAGIARISM_COMMON_DF: int = Field(default=5, ge=2)

    # --- HTTP ---
    CORS_ALLOWED_ORIGINS: Annotated[list[str], NoDecode] = [
        'http://localhost:3001',
        'http://127.0.0.1:3001',
    ]
    FLASK_ENV: Literal['development', 'production'] = 'development'
    FLASK_HOST: str = '0.0.0.0'
    FLASK_PORT: int = 5002

    @field_validator('FASTROUTER_API_KEY', 'GROQ_API_KEY')
    @classmethod
    def _key_for_selected_provider(cls, v: Optional[str], info: ValidationInfo) -> Optional[str]:
        # A field-level check (not model-level) so it is reported alongside any
        # other missing variables instead of only after they are fixed.
        provider = info.data.get('LLM_PROVIDER')
        if provider and info.field_name == f'{provider.upper()}_API_KEY' and not (v and v.strip()):
            raise ValueError(f'is required when LLM_PROVIDER={provider}')
        return v.strip() if v else v

    @field_validator('SUPABASE_URL')
    @classmethod
    def _supabase_url_is_https(cls, v: str) -> str:
        v = v.strip().rstrip('/')
        if not v.startswith('https://'):
            raise ValueError('must start with https:// (e.g. https://<project-ref>.supabase.co)')
        if v.endswith('/rest/v1'):
            raise ValueError('use the project URL, without the /rest/v1 suffix')
        return v

    @field_validator('SUPABASE_SERVICE_ROLE_KEY')
    @classmethod
    def _service_key_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError('is empty')
        return v.strip()

    @field_validator('CORS_ALLOWED_ORIGINS', mode='before')
    @classmethod
    def _split_origins(cls, v):
        if isinstance(v, str):
            v = [o.strip().rstrip('/') for o in v.split(',')]
        origins = [o for o in v if o]
        if '*' in origins:
            raise ValueError("'*' is not allowed; list the frontend origins explicitly")
        return origins

    @field_validator('FAISS_INDEX_PATH', 'PDF_DIRECTORY', 'EMBEDDING_CACHE_DIR', 'PLAGIARISM_INDEX_PATH')
    @classmethod
    def _resolve_against_service_dir(cls, v: Path) -> Path:
        # Relative paths are relative to rag_service/, not the current directory.
        return v if v.is_absolute() else SERVICE_DIR / v

    @model_validator(mode='after')
    def _fill_defaults(self):
        if not self.MODEL_NAME:
            self.MODEL_NAME = DEFAULT_MODELS[self.LLM_PROVIDER]
        if not self.SUPABASE_JWT_ISSUER:
            self.SUPABASE_JWT_ISSUER = f'{self.SUPABASE_URL}/auth/v1'
        if self.CHUNK_OVERLAP >= self.CHUNK_SIZE:
            raise ValueError('CHUNK_OVERLAP must be smaller than CHUNK_SIZE')
        return self

    @property
    def supabase_jwks_url(self) -> str:
        return f'{self.SUPABASE_URL}/auth/v1/.well-known/jwks.json'

    @property
    def llm_base_url(self) -> str:
        return PROVIDER_BASE_URLS[self.LLM_PROVIDER]

    @property
    def llm_api_key(self) -> str:
        return getattr(self, f'{self.LLM_PROVIDER.upper()}_API_KEY')


def _load_settings() -> Settings:
    try:
        return Settings()
    except ValidationError as exc:
        lines = []
        for err in exc.errors():
            field = '.'.join(str(p) for p in err['loc']) or 'config'
            msg = 'is required but not set' if err['type'] == 'missing' else err['msg'].removeprefix('Value error, ')
            lines.append(f'  - {field}: {msg}')
        logger.critical(
            'Invalid configuration. Fix these environment variables '
            '(see rag_service/.env.example):\n%s',
            '\n'.join(lines),
        )
        sys.exit(1)


settings = _load_settings()
