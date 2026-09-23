"""
Flask API for Python RAG Service

Exposes endpoints for:
- Health check
- Full Paper Generation
- Conference search
- Project recommendations (blueprint in recommendations_api.py)

Called directly by the Next.js frontend.
"""

import logging
import sys
import time

from config.log import configure_logging

# Logging must be configured before settings load, so a config error is printed
# through the same stdout handler Render captures.
configure_logging()

from flask import Flask, g, request, jsonify
from flask_cors import CORS

from config.sections import SECTION_ORDER
from config.settings import settings
from core import db
from core.auth import require_auth, resolve_mode
from core.conference_scraper import ConferenceScraper
from core.input_expansion import expand_questionnaire, is_new_format, merge_for_generation
from core.rag_pipeline import get_rag_pipeline
from recommendations_api import recommendations_bp

logger = logging.getLogger("app")

# Initialize Flask app
app = Flask(__name__)
# Explicit origin allowlist (config rejects "*"). Auth is a Bearer header, not
# cookies, so credentialed CORS is not needed and stays off.
CORS(app, resources={r"/*": {"origins": settings.CORS_ALLOWED_ORIGINS}}, supports_credentials=False)
app.register_blueprint(recommendations_bp)

logger.info("Python RAG service initialization (env=%s)", settings.FLASK_ENV)
logger.info("CORS allowed origins: %s", ", ".join(settings.CORS_ALLOWED_ORIGINS))
# Probe JWKS now so the active verification path (jwks / hs256) is in the boot log.
resolve_mode()

# Initialize RAG pipeline
try:
    rag_pipeline = get_rag_pipeline()
except Exception:
    logger.exception("Failed to initialize RAG pipeline")
    sys.exit(1)

# Initialize Scraper
scraper = ConferenceScraper()


@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'healthy',
        'service': 'python-rag-service',
        'llm_provider': rag_pipeline.llm_client.provider,
        'model': rag_pipeline.llm_client.model_name,
        'auth_mode': resolve_mode() or 'unresolved',
    }), 200


@app.route('/', methods=['GET'])
def root():
    return jsonify({'status': 'running', 'message': 'Kraper RAG Service'}), 200


@app.route('/expand', methods=['POST'])
def expand():
    """
    Expand the 3-step questionnaire into the structured fields the section
    prompts use, so the user can review/edit them before generating.
    Returns: { fields: {...}, removed: [{field, sentence, unsupported}] }
    """
    try:
        answers = request.get_json()
        if not answers or not answers.get('research_topic'):
            return jsonify({'error': 'InvalidRequest', 'message': 'Missing research_topic'}), 400

        logger.info("Received expansion request for: %s", answers.get('research_topic'))
        return jsonify(expand_questionnaire(answers)), 200

    except Exception as e:
        logger.exception("Error in /expand: %s", e)
        return jsonify({'error': 'ExpansionError', 'message': str(e)}), 500


def _elapsed_ms(start):
    return int((time.monotonic() - start) * 1000)


@app.route('/generate', methods=['POST'])
@require_auth
def generate_paper():
    """
    Generate FULL research paper endpoint. Requires a Supabase access token.

    Accepts the 3-step form answers plus an optional `expanded` object (the
    reviewed output of /expand). Without it, expansion runs here first. The
    legacy 29-field payload is still accepted and used as-is.

    Persists the paper, its authors and every section for the caller, and logs
    one generation_event per LLM call plus one per-paper summary row
    (section_key NULL), which is what the full_paper quota counts.
    """
    user_id = g.user_id
    questionnaire = request.get_json(silent=True)

    if not questionnaire or 'domain' not in questionnaire:
        return jsonify({
            'error': 'InvalidRequest',
            'message': 'Missing domain or questionnaire data'
        }), 400

    if not db.check_quota(user_id, 'full_paper'):
        return jsonify({
            'error': 'QuotaExceeded',
            'message': 'You have used all paper generations in your plan for this month.'
        }), 429

    try:
        paper_id = db.create_paper(user_id, questionnaire)
    except db.PaperLimitError as e:
        return jsonify({'error': 'PaperLimitReached', 'message': str(e)}), 429

    logger.info("Received paper generation request for: %s (paper %s)", questionnaire.get('research_topic'), paper_id)

    model = rag_pipeline.llm_client.model_name
    provider = rag_pipeline.llm_client.provider
    totals = {'prompt': 0, 'completion': 0}
    started = time.monotonic()

    def record_section(section, result, duration_ms, error):
        prompt_tokens = result.prompt_tokens if result else None
        completion_tokens = result.completion_tokens if result else None
        totals['prompt'] += prompt_tokens or 0
        totals['completion'] += completion_tokens or 0
        # Event first: it is best-effort and must survive a failing section write.
        db.log_generation_event(
            user_id, paper_id, 'full_paper', section.key, model, provider,
            prompt_tokens, completion_tokens, duration_ms,
            error is None, str(error) if error else None,
        )
        tokens_used = None
        if prompt_tokens is not None or completion_tokens is not None:
            tokens_used = (prompt_tokens or 0) + (completion_tokens or 0)
        db.upsert_section(
            user_id, paper_id, section.key, section.heading, SECTION_ORDER[section.key],
            content=result.text if result else None,
            status='generated' if error is None else 'failed',
            model=model, provider=provider, tokens_used=tokens_used,
            generation_error=str(error) if error else None,
        )

    try:
        db.upsert_paper_authors(user_id, paper_id, questionnaire.get('authors') or [])
        db.mark_paper_status(user_id, paper_id, 'generating')

        expansion = None
        if is_new_format(questionnaire):
            expanded_fields = questionnaire.get('expanded')
            if not expanded_fields:
                # Once per generation, before the section loop.
                expand_start = time.monotonic()
                try:
                    expansion = expand_questionnaire(questionnaire)
                except Exception as e:
                    db.log_generation_event(
                        user_id, paper_id, 'full_paper', 'input_expansion', model, provider,
                        None, None, _elapsed_ms(expand_start), False, str(e),
                    )
                    raise
                db.log_generation_event(
                    user_id, paper_id, 'full_paper', 'input_expansion', model, provider,
                    None, None, _elapsed_ms(expand_start), True, None,
                )
                expanded_fields = expansion['fields']
            questionnaire = merge_for_generation(questionnaire, expanded_fields)

        # Run RAG pipeline for full paper
        result = rag_pipeline.generate_full_paper(questionnaire, on_section=record_section)
        if expansion:
            # Hand the expansion back so the client can cache it for regeneration.
            result['expanded'] = expansion

        db.set_generation_metadata(user_id, paper_id, result['metadata'])
        db.mark_paper_status(user_id, paper_id, 'generated')
        db.log_generation_event(
            user_id, paper_id, 'full_paper', None, model, provider,
            totals['prompt'], totals['completion'], _elapsed_ms(started), True, None,
        )

        result['paper_id'] = paper_id
        return jsonify(result), 200

    except Exception as e:
        logger.exception("Error in /generate (paper %s): %s", paper_id, e)
        db.log_generation_event(
            user_id, paper_id, 'full_paper', None, model, provider,
            totals['prompt'], totals['completion'], _elapsed_ms(started), False, str(e),
        )
        try:
            # Back to draft so it is not stuck in 'generating'; failed sections keep their error.
            db.mark_paper_status(user_id, paper_id, 'draft')
        except Exception:
            logger.exception("Could not reset status of paper %s", paper_id)
        return jsonify({
            'error': 'GenerationError',
            'message': str(e),
            'paper_id': paper_id,
        }), 500


@app.route('/conferences', methods=['POST'])
@require_auth
def get_conferences():
    """
    Get conferences for a domain. Requires a Supabase access token.
    Accepts: { domain: "keywords" }
    """
    started = time.monotonic()
    try:
        data = request.get_json(silent=True) or {}
        domain = data.get('domain', 'General')

        # Scrape (may call the LLM several times; logged as one event per request)
        try:
            results = scraper.get_conferences(domain)
        except Exception as e:
            db.log_generation_event(
                g.user_id, None, 'conference_search', None, settings.MODEL_NAME, settings.LLM_PROVIDER,
                None, None, _elapsed_ms(started), False, str(e),
            )
            raise
        db.log_generation_event(
            g.user_id, None, 'conference_search', None, settings.MODEL_NAME, settings.LLM_PROVIDER,
            None, None, _elapsed_ms(started), True, None,
        )

        return jsonify({
            "status": "success",
            "count": len(results),
            "data": results
        }), 200
    except Exception as e:
        logger.exception("Error in /conferences: %s", e)
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500


if __name__ == '__main__':
    app.run(
        host=settings.FLASK_HOST,
        port=settings.FLASK_PORT,
        debug=(settings.FLASK_ENV == 'development')
    )
