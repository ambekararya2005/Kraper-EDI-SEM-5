"""
Flask API for Python RAG Service

Exposes endpoints for:
- Health check (/health, and /health/rag for retrieval)
- Full Paper Generation (Server-Sent Events, or JSON with ?stream=false)
- Conference search
- Originality (plagiarism) check of a saved paper
- Project recommendations (blueprint in recommendations_api.py)

Called directly by the Next.js frontend.
"""

import json
import logging
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone

from config.log import configure_logging

# Logging must be configured before settings load, so a config error is printed
# through the same stdout handler Render captures.
configure_logging()

from flask import Flask, Response, g, request, jsonify
from flask_cors import CORS

from config.settings import settings
from core import db, formatting, plagiarism
from core.auth import require_auth, resolve_mode
from core import conference_scraper
from core.generation import GenerationRun
from core.input_expansion import expand_questionnaire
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

@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'healthy',
        'service': 'python-rag-service',
        'llm_provider': rag_pipeline.llm_client.provider,
        'model': rag_pipeline.llm_client.model_name,
        'auth_mode': resolve_mode() or 'unresolved',
    }), 200


@app.route('/health/rag', methods=['GET'])
def health_rag():
    """
    Is retrieval actually on? Runs one real similarity search. 200 when live,
    503 otherwise, so an uptime monitor can alert on it.
    """
    status = rag_pipeline.rag_status()
    return jsonify(status), 200 if status['retrieval_live'] else 503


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
@require_auth
def generate_paper():
    """
    Generate FULL research paper endpoint. Requires a Supabase access token.

    Accepts the 3-step form answers plus an optional `expanded` object (the
    reviewed output of /expand). Without it, expansion runs here first. The
    legacy 29-field payload is still accepted and used as-is.

    Default response is a Server-Sent Events stream (see core/generation.py):
      event: start  -> {paper_id, total}
      (message)     -> {section_key, status, completed, total, heading, content|error}
                       one per completed section
      event: done   -> the legacy JSON result + {paper_id, status, failed_sections}
      event: error  -> {error, message, paper_id}
    ?stream=false returns the legacy JSON body instead, once everything is done.

    Every section is saved as soon as it completes; the run keeps going (and
    saving) even if the client disconnects.
    """
    user_id = g.user_id
    stream = request.args.get('stream', 'true').lower() not in ('false', '0', 'no')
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

    logger.info("Received paper generation request for: %s (paper %s, stream=%s)",
                questionnaire.get('research_topic'), paper_id, stream)

    run = GenerationRun(rag_pipeline, user_id, paper_id, questionnaire).start()

    if not stream:
        return _generation_json(run)

    return Response(
        _generation_sse(run),
        mimetype='text/event-stream',
        headers={'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no'},
    )


def _generation_sse(run):
    for item in run.iter_events(heartbeat=15):
        if item is None:
            yield ': keepalive\n\n'
            continue
        name, data = item
        payload = json.dumps(data)
        # Section progress uses the default "message" event so a plain
        # EventSource.onmessage handler sees it; the rest are named.
        if name == 'section':
            yield f'data: {payload}\n\n'
        else:
            yield f'event: {name}\ndata: {payload}\n\n'


def _generation_json(run):
    """The pre-streaming response shape, for ?stream=false."""
    for name, data in run.iter_events():
        if name == 'error':
            return jsonify(data), 500
        if name == 'done':
            if data['failed_sections']:
                return jsonify({
                    'error': 'GenerationError',
                    'message': f"{len(data['failed_sections'])} section(s) failed: "
                               f"{', '.join(data['failed_sections'])}. Completed sections were saved.",
                    'paper_id': data['paper_id'],
                    'failed_sections': data['failed_sections'],
                }), 500
            return jsonify(data), 200


@app.route('/papers/<paper_id>/format', methods=['POST'])
@require_auth
def format_paper(paper_id):
    """
    Render a saved paper to LaTeX on the server (the single source of truth).

    Body (optional): {"mode": "IEEE"}; defaults to the paper's formatting_mode.
    Returns {latex, mode, figures: [{latex_path, file_name, url}], warnings, stats}.
    Each section's fragment is also stored in paper_sections.latex_content.
    No docx_url/pdf_url yet: producing those needs a TeX toolchain on the server.
    """
    try:
        uuid.UUID(paper_id)
    except ValueError:
        return jsonify({'error': 'NotFound', 'message': 'Paper not found'}), 404

    try:
        bundle = db.load_paper_bundle(g.user_id, paper_id)
    except db.PaperNotFound:
        # Same answer for "missing" and "someone else's": no existence leak.
        return jsonify({'error': 'NotFound', 'message': 'Paper not found'}), 404

    body = request.get_json(silent=True) or {}
    mode = str(body.get('mode') or bundle['paper'].get('formatting_mode') or 'IEEE').upper()
    try:
        template = formatting.get_template(mode)
    except formatting.UnsupportedFormat as e:
        return jsonify({'error': 'FormatNotSupported', 'message': str(e),
                        'supported': list(formatting.TEMPLATES)}), 501
    except ValueError as e:
        return jsonify({'error': 'InvalidRequest', 'message': str(e)}), 400

    rendered = template.render(formatting.PaperBundle(**bundle))

    # Persist per-section LaTeX only where it changed: every change to
    # latex_content bumps the section's version history.
    stored = {s['section_key']: s.get('latex_content') for s in bundle['sections']}
    for key, fragment in rendered.sections.items():
        if key in stored and stored[key] != fragment:
            db.update_section_latex(g.user_id, paper_id, key, fragment)

    figures = []
    for fig in rendered.figures:
        try:
            url = db.signed_asset_url(g.user_id, fig['storage_path'])
        except Exception as e:
            logger.warning("No signed URL for asset %s: %s", fig['asset_id'], e)
            url = None
        figures.append({'latex_path': fig['latex_path'], 'file_name': fig['file_name'], 'url': url})

    return jsonify({
        'latex': rendered.latex,
        'mode': mode,
        'figures': figures,
        'warnings': rendered.warnings,
        'stats': rendered.stats,
    }), 200


def _elapsed_ms(start):
    return int((time.monotonic() - start) * 1000)


def _valid_paper_id(paper_id):
    try:
        uuid.UUID(paper_id)
        return True
    except ValueError:
        return False


@app.route('/papers/<paper_id>/plagiarism', methods=['POST'])
@require_auth
def check_plagiarism(paper_id):
    """
    Run the originality check on the saved paper (core/plagiarism.py) and store
    the report. Checks what is saved in paper_sections, so edits saved since
    generation are what gets checked. Returns the report.
    """
    if not _valid_paper_id(paper_id):
        return jsonify({'error': 'NotFound', 'message': 'Paper not found'}), 404
    try:
        bundle = db.load_paper_bundle(g.user_id, paper_id)
        metadata = db.generation_metadata(g.user_id, paper_id)
    except db.PaperNotFound:
        return jsonify({'error': 'NotFound', 'message': 'Paper not found'}), 404

    if not any((s.get('content') or '').strip() for s in bundle['sections']):
        return jsonify({'error': 'NothingToCheck', 'message': 'This paper has no generated text yet.'}), 400

    started = time.monotonic()
    try:
        report = plagiarism.get_checker(rag_pipeline).check(
            bundle['sections'], bundle['references'], metadata.get('literature') or [])
    except Exception as e:
        logger.exception("Plagiarism check of paper %s failed", paper_id)
        db.log_generation_event(g.user_id, paper_id, 'plagiarism_check', None, None, None,
                                None, None, _elapsed_ms(started), False, str(e))
        return jsonify({'error': 'CheckFailed', 'message': 'The originality check failed.'}), 500

    db.log_generation_event(g.user_id, paper_id, 'plagiarism_check', None, None, None,
                            None, None, _elapsed_ms(started), True, None)
    try:
        db.insert_plagiarism_report(g.user_id, paper_id, report)
    except Exception as e:
        # The report is still returned; it just won't be there after a reload.
        logger.warning("Could not save plagiarism report for paper %s: %s", paper_id, e)
        report['notes'].append('This report could not be saved and will not be shown after a reload.')
    logger.info("Paper %s originality: %s", paper_id, report['summary'])
    return jsonify(report), 200


@app.route('/papers/<paper_id>/plagiarism', methods=['GET'])
@require_auth
def latest_plagiarism(paper_id):
    """The newest stored originality report, or 404 if the paper was never checked."""
    if not _valid_paper_id(paper_id):
        return jsonify({'error': 'NotFound', 'message': 'Paper not found'}), 404
    try:
        report = db.latest_plagiarism_report(g.user_id, paper_id)
    except db.PaperNotFound:
        return jsonify({'error': 'NotFound', 'message': 'Paper not found'}), 404
    except Exception as e:
        logger.warning("Could not read plagiarism report for paper %s: %s", paper_id, e)
        report = None
    if report is None:
        return jsonify({'error': 'NoReport', 'message': 'No originality check has been run yet.'}), 404
    return jsonify(report), 200


CONFERENCE_CACHE_TTL = timedelta(hours=24)
CONFERENCE_MIN_REFRESH = timedelta(minutes=10)     # floor for a forced refresh


@app.route('/conferences', methods=['POST'])
@require_auth
def get_conferences():
    """
    Cache refresh + read for the conference finder. Requires a Supabase token.
    Body: {"domain": "computer vision", "refresh": false}

    The frontend reads public.conferences directly from Supabase; it calls this
    only when a topic has no rows or they are stale. Real sources only
    (core/conference_scraper.py); if none can be reached the answer is an empty
    list with status "unavailable" and the per-source reasons.
    """
    body = request.get_json(silent=True) or {}
    domain = str(body.get('domain') or '').strip()
    query = conference_scraper.normalize_query(domain)
    if not query:
        return jsonify({'status': 'error', 'message': 'Missing domain'}), 400

    now = datetime.now(timezone.utc)
    last = db.conferences_fetched_at(query)
    age = now - last if last else None
    stale = age is None or age > CONFERENCE_CACHE_TTL
    forced = bool(body.get('refresh')) and (age is None or age > CONFERENCE_MIN_REFRESH)
    if not (stale or forced):
        rows = db.list_conferences(query, now.date())
        return jsonify({'status': 'cached', 'refreshed': False, 'fetched_at': last.isoformat(),
                        'count': len(rows), 'data': rows}), 200

    started = time.monotonic()
    try:
        result = conference_scraper.find_conferences(domain, today=now.date(), relevance=rag_pipeline.relevance)
    except Exception as e:
        logger.exception("Conference refresh for %r failed", query)
        db.log_generation_event(g.user_id, None, 'conference_search', None, None, None,
                                None, None, _elapsed_ms(started), False, str(e))
        return jsonify({'status': 'error', 'message': 'Conference refresh failed', 'data': []}), 500

    db.log_generation_event(g.user_id, None, 'conference_search', None, None, None,
                            None, None, _elapsed_ms(started), result.status != 'unavailable',
                            None if result.status != 'unavailable' else 'all conference sources failed')

    if result.status == 'unavailable':
        return jsonify({
            'status': 'unavailable',
            'message': 'No conference source could be reached. Nothing is shown rather than guessed.',
            'sources': result.sources, 'count': 0, 'data': [],
        }), 503

    rows_out = [conference_scraper.to_row(v, domain, query) for v in result.venues]
    db.upsert_conferences(rows_out)
    db.untag_conferences(query, {r['external_id'] for r in rows_out})
    rows = db.list_conferences(query, now.date())
    return jsonify({
        'status': result.status, 'refreshed': True, 'sources': result.sources,
        'dropped': {'expired': result.dropped_expired, 'journals': result.dropped_journals,
                    'off_topic': result.dropped_off_topic},
        'count': len(rows), 'data': rows,
    }), 200


if __name__ == '__main__':
    app.run(
        host=settings.FLASK_HOST,
        port=settings.FLASK_PORT,
        debug=(settings.FLASK_ENV == 'development')
    )
