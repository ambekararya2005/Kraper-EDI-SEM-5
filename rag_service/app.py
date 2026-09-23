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

from config.log import configure_logging

# Logging must be configured before settings load, so a config error is printed
# through the same stdout handler Render captures.
configure_logging()

from flask import Flask, request, jsonify
from flask_cors import CORS

from config.settings import settings
from core.conference_scraper import ConferenceScraper
from core.input_expansion import expand_questionnaire, is_new_format, merge_for_generation
from core.rag_pipeline import get_rag_pipeline
from recommendations_api import recommendations_bp

logger = logging.getLogger("app")

# Initialize Flask app
app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": settings.CORS_ALLOWED_ORIGINS}}, supports_credentials=True)
app.register_blueprint(recommendations_bp)

logger.info("Python RAG service initialization (env=%s)", settings.FLASK_ENV)
logger.info("CORS allowed origins: %s", ", ".join(settings.CORS_ALLOWED_ORIGINS))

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
        'model': rag_pipeline.llm_client.model_name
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


@app.route('/generate', methods=['POST'])
def generate_paper():
    """
    Generate FULL research paper endpoint.

    Accepts the 3-step form answers plus an optional `expanded` object (the
    reviewed output of /expand). Without it, expansion runs here first. The
    legacy 29-field payload is still accepted and used as-is.
    """
    try:
        questionnaire = request.get_json()

        if not questionnaire or 'domain' not in questionnaire:
            return jsonify({
                'error': 'InvalidRequest',
                'message': 'Missing domain or questionnaire data'
            }), 400

        logger.info("Received paper generation request for: %s", questionnaire.get('research_topic'))

        expansion = None
        if is_new_format(questionnaire):
            expanded_fields = questionnaire.get('expanded')
            if not expanded_fields:
                # Once per generation, before the section loop.
                expansion = expand_questionnaire(questionnaire)
                expanded_fields = expansion['fields']
            questionnaire = merge_for_generation(questionnaire, expanded_fields)

        # Run RAG pipeline for full paper
        result = rag_pipeline.generate_full_paper(questionnaire)
        if expansion:
            # Hand the expansion back so the client can cache it for regeneration.
            result['expanded'] = expansion

        return jsonify(result), 200

    except Exception as e:
        logger.exception("Error in /generate: %s", e)
        return jsonify({
            'error': 'GenerationError',
            'message': str(e)
        }), 500


@app.route('/conferences', methods=['POST'])
def get_conferences():
    """
    Get conferences for a domain
    Accepts: { domain: "keywords" }
    """
    try:
        data = request.get_json()
        domain = data.get('domain', 'General')

        # Scrape
        results = scraper.get_conferences(domain)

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
