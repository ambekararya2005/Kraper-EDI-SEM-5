"""Logging setup: plain lines to stdout at INFO, which Render captures."""

import logging
import sys


def configure_logging(level: int = logging.INFO) -> None:
    logging.basicConfig(
        stream=sys.stdout,
        level=level,
        format='%(asctime)s %(levelname)s [%(name)s] %(message)s',
        force=True,
    )
    # Third-party clients are chatty at INFO (one line per HTTP request).
    for noisy in ('httpx', 'httpcore', 'urllib3', 'huggingface_hub', 'fastembed'):
        logging.getLogger(noisy).setLevel(logging.WARNING)
