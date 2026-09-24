"""
Supabase data layer for the RAG service.

Uses the service-role key, which BYPASSES ROW LEVEL SECURITY. Nothing in the
database stops this module from reading or writing another user's rows, so the
rules are enforced here instead:

  * Every public function takes an explicit user_id (the verified JWT `sub`,
    see core/auth.py). It is never inferred from the payload or a paper row.
  * Tables with a user_id column (papers, generation_events, profiles) are
    always filtered on it.
  * Child tables with no user_id column (paper_authors, paper_sections) are
    only touched after _require_paper() has confirmed that paper belongs to
    user_id. Paper ownership never changes, so check-then-write is safe.

The quota check reimplements public.can_generate() here, because that function
reads auth.uid(), which is NULL for the service role (it would always say no).
"""

import logging
from datetime import datetime, timezone

from postgrest.exceptions import APIError
from supabase import Client, create_client

from config.sections import SECTION_KEYS, SECTION_ORDER
from config.settings import settings

logger = logging.getLogger(__name__)

# Mirrors the enum types in supabase/migrations/20260923000100_init_types_and_helpers.sql
PAPER_STATUSES = {'draft', 'generating', 'generated', 'editing', 'submitted', 'published', 'archived'}
SECTION_STATUSES = {'pending', 'generating', 'generated', 'edited', 'failed'}
GENERATION_KINDS = {'full_paper', 'section', 'conference_search', 'idea_analysis', 'reference_lookup'}
REFERENCE_SOURCES = {'faiss_corpus', 'openalex', 'crossref', 'semantic_scholar', 'manual', 'llm_generated'}

# plan_limits column per metered kind; other kinds are unmetered (as in can_generate).
QUOTA_COLUMNS = {
    'full_paper': 'monthly_paper_generations',
    'section': 'monthly_section_regenerations',
    'conference_search': 'monthly_conference_searches',
}

ERROR_MESSAGE_MAX = 2000

_client = None


class PaperNotFound(Exception):
    """The paper does not exist or does not belong to this user."""


class PaperLimitError(Exception):
    """papers_enforce_cap rejected the insert: the plan's saved-paper cap is reached."""


def _db() -> Client:
    global _client
    if _client is None:
        _client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
    return _client


def _require_user_id(user_id):
    if not user_id:
        raise ValueError('user_id is required')


def _require_paper(user_id, paper_id):
    """Raise PaperNotFound unless paper_id exists AND belongs to user_id."""
    _require_user_id(user_id)
    res = (
        _db().table('papers').select('id')
        .eq('id', paper_id).eq('user_id', user_id)
        .limit(1).execute()
    )
    if not res.data:
        raise PaperNotFound(paper_id)


def _clean(value):
    """Blank strings become NULL rather than ''."""
    if value is None:
        return None
    value = str(value).strip()
    return value or None


def create_paper(user_id, questionnaire) -> str:
    """Insert a draft paper owned by user_id and return its id."""
    _require_user_id(user_id)
    topic = _clean(questionnaire.get('research_topic'))
    row = {
        'user_id': user_id,
        'title': topic or 'Untitled Paper',
        'domain': _clean(questionnaire.get('domain')),
        'research_topic': topic,
        'status': 'draft',
    }
    try:
        res = _db().table('papers').insert(row).execute()
    except APIError as e:
        if e.code == '23514':  # check_violation raised by papers_enforce_cap
            raise PaperLimitError(e.message) from e
        raise
    return res.data[0]['id']


def upsert_paper_authors(user_id, paper_id, authors):
    """Replace the paper's author list with `authors`, in order (position 0..n-1)."""
    _require_paper(user_id, paper_id)

    rows = []
    for author in authors or []:
        name = _clean(author.get('name'))
        if not name:
            continue
        rows.append({
            'paper_id': paper_id,
            'position': len(rows),
            'name': name,
            'email': _clean(author.get('email')),
            'department': _clean(author.get('department')),
            'institution': _clean(author.get('institution')),
            'orcid': _clean(author.get('orcid')),
            'is_corresponding': bool(author.get('is_corresponding', False)),
        })

    # Ownership verified above; paper_authors has no user_id column.
    _db().table('paper_authors').delete().eq('paper_id', paper_id).gte('position', len(rows)).execute()
    if rows:
        _db().table('paper_authors').upsert(rows, on_conflict='paper_id,position').execute()


def upsert_section(user_id, paper_id, section_key, heading, display_order, content,
                   status, model, provider, tokens_used, generation_error=None):
    """Insert or update one section row, keyed by (paper_id, section_key)."""
    if section_key not in SECTION_ORDER:
        raise ValueError(f'unknown section_key {section_key!r}; expected one of {SECTION_KEYS}')
    if display_order != SECTION_ORDER[section_key]:
        raise ValueError(f'display_order for {section_key} must be {SECTION_ORDER[section_key]}, got {display_order}')
    if status not in SECTION_STATUSES:
        raise ValueError(f'invalid section status {status!r}')
    _require_paper(user_id, paper_id)

    row = {
        'paper_id': paper_id,
        'section_key': section_key,
        'heading': heading,
        'display_order': display_order,
        'content': content,
        'status': status,
        'generated_by_model': model,
        'generated_by_provider': provider,
        'tokens_used': tokens_used,
        'generation_error': generation_error[:ERROR_MESSAGE_MAX] if generation_error else None,
    }
    # Ownership verified above; paper_sections has no user_id column.
    _db().table('paper_sections').upsert(row, on_conflict='paper_id,section_key').execute()


def update_section_content(user_id, paper_id, section_key, content):
    """Rewrite one section's text (e.g. after citation renumbering), keeping its provenance."""
    if section_key not in SECTION_ORDER:
        raise ValueError(f'unknown section_key {section_key!r}')
    _require_paper(user_id, paper_id)
    # Ownership verified above; paper_sections has no user_id column.
    _db().table('paper_sections').update({'content': content}) \
        .eq('paper_id', paper_id).eq('section_key', section_key).execute()


def load_paper_bundle(user_id, paper_id):
    """
    The paper and all its child rows, for formatting. The paper is looked up by
    id AND user_id; child tables (no user_id column) are read only after that.
    Raises PaperNotFound for a missing or someone else's paper.
    """
    _require_user_id(user_id)
    res = (
        _db().table('papers')
        .select('id,title,domain,research_topic,formatting_mode,status')
        .eq('id', paper_id).eq('user_id', user_id).limit(1).execute()
    )
    if not res.data:
        raise PaperNotFound(paper_id)
    paper = res.data[0]

    def rows(table, columns, order):
        return _db().table(table).select(columns).eq('paper_id', paper_id).order(order).execute().data or []

    return {
        'paper': paper,
        'authors': rows('paper_authors', 'position,name,email,department,institution,orcid,is_corresponding', 'position'),
        'sections': rows('paper_sections', 'id,section_key,heading,display_order,content,latex_content,status', 'display_order'),
        'references': rows('paper_references', 'position,raw_citation,title,doi,url,source,is_verified', 'position'),
        'assets': rows('paper_assets', 'id,section_id,storage_path,file_name,mime_type,label,caption,display_order,created_at',
                       'display_order'),
    }


def update_section_latex(user_id, paper_id, section_key, latex):
    """Store the server-rendered LaTeX for one section (what the editor loads)."""
    if section_key not in SECTION_ORDER:
        raise ValueError(f'unknown section_key {section_key!r}')
    _require_paper(user_id, paper_id)
    # Ownership verified above; paper_sections has no user_id column.
    _db().table('paper_sections').update({'latex_content': latex}) \
        .eq('paper_id', paper_id).eq('section_key', section_key).execute()


ASSET_BUCKET = 'paper-assets'


def signed_asset_url(user_id, storage_path, expires_in=3600):
    """
    Short-lived download URL for an uploaded figure. The service role could sign
    any object, so the path must sit in the caller's own folder
    (<user_id>/<paper_id>/<file>, per the bucket policy).
    """
    path = storage_path[len(ASSET_BUCKET) + 1:] if storage_path.startswith(ASSET_BUCKET + '/') else storage_path
    if path.split('/', 1)[0] != user_id:
        raise PermissionError(f'asset path {storage_path!r} is outside the user folder')
    result = _db().storage.from_(ASSET_BUCKET).create_signed_url(path, expires_in)
    return result.get('signedURL') or result.get('signedUrl')


def replace_paper_references(user_id, paper_id, rows):
    """
    Replace the paper's reference list. rows: dicts with position, raw_citation,
    title, authors, venue, year, doi, url, source, is_verified, verified_at,
    verification_note. The table's paper_references_verified_needs_id check
    rejects is_verified without a DOI or URL; that is deliberately not caught.
    """
    for row in rows:
        if row['source'] not in REFERENCE_SOURCES:
            raise ValueError(f"invalid reference source {row['source']!r}")
    _require_paper(user_id, paper_id)
    # Ownership verified above; paper_references has no user_id column.
    _db().table('paper_references').delete().eq('paper_id', paper_id).execute()
    if rows:
        _db().table('paper_references').insert([{**row, 'paper_id': paper_id} for row in rows]).execute()


def _update_paper(user_id, paper_id, fields):
    _require_user_id(user_id)
    res = (
        _db().table('papers').update(fields)
        .eq('id', paper_id).eq('user_id', user_id)
        .execute()
    )
    if not res.data:
        raise PaperNotFound(paper_id)


def mark_paper_status(user_id, paper_id, status):
    if status not in PAPER_STATUSES:
        raise ValueError(f'invalid paper status {status!r}')
    fields = {'status': status}
    if status == 'generated':
        fields['last_generated_at'] = datetime.now(timezone.utc).isoformat()
    _update_paper(user_id, paper_id, fields)


def set_generation_metadata(user_id, paper_id, metadata):
    if not isinstance(metadata, dict):
        raise ValueError('metadata must be a dict (generation_metadata is a JSON object)')
    _update_paper(user_id, paper_id, {'generation_metadata': metadata})


def log_generation_event(user_id, paper_id, kind, section_key, model, provider,
                         prompt_tokens, completion_tokens, duration_ms, success,
                         error_message):
    """
    Append one row to generation_events. Best effort: a logging failure is
    logged and swallowed so it never fails the generation it describes.
    """
    _require_user_id(user_id)
    if kind not in GENERATION_KINDS:
        raise ValueError(f'invalid generation kind {kind!r}')

    try:
        if paper_id is not None:
            _require_paper(user_id, paper_id)
        total_tokens = None
        if prompt_tokens is not None or completion_tokens is not None:
            total_tokens = (prompt_tokens or 0) + (completion_tokens or 0)
        _db().table('generation_events').insert({
            'user_id': user_id,
            'paper_id': paper_id,
            'kind': kind,
            'section_key': section_key,
            'model': model,
            'provider': provider,
            'prompt_tokens': prompt_tokens,
            'completion_tokens': completion_tokens,
            'total_tokens': total_tokens,
            'duration_ms': duration_ms,
            'success': bool(success),
            'error_message': error_message[:ERROR_MESSAGE_MAX] if error_message else None,
        }).execute()
    except Exception:
        logger.exception(
            "Failed to log generation event (user=%s paper=%s kind=%s section=%s)",
            user_id, paper_id, kind, section_key,
        )


def check_quota(user_id, kind) -> bool:
    """
    True if user_id may start another `kind` generation this calendar month (UTC).
    Same rules as public.can_generate(), but for an explicit user.

    For 'full_paper', only the per-paper summary rows (section_key IS NULL) are
    counted: the per-LLM-call rows logged during a generation carry a
    section_key and must not each count as a paper.
    """
    _require_user_id(user_id)
    if kind not in GENERATION_KINDS:
        raise ValueError(f'invalid generation kind {kind!r}')

    profile = (
        _db().table('profiles').select('subscription_tier')
        .eq('id', user_id).limit(1).execute()
    )
    if not profile.data:
        return False
    tier = profile.data[0]['subscription_tier']

    column = QUOTA_COLUMNS.get(kind)
    if column is None:
        return True

    limits = _db().table('plan_limits').select(column).eq('tier', tier).limit(1).execute()
    limit = limits.data[0][column] if limits.data else None
    if limit is None or limit < 0:
        return True  # unlimited (can_generate treats a missing limit the same way)

    month_start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    query = (
        _db().table('generation_events').select('id', count='exact', head=True)
        .eq('user_id', user_id).eq('kind', kind).eq('success', True)
        .gte('created_at', month_start.isoformat())
    )
    if kind == 'full_paper':
        query = query.is_('section_key', 'null')
    used = query.execute().count or 0
    return used < limit
