"""
RAG Pipeline - Retrieval Augmented Generation

Core logic for:
1. Loading the FAISS vector store (built by core/ingest.py)
2. Per-section similarity search
3. Constructing prompts
4. Generating sections with the LLM, in parallel stages
"""

import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from typing import Optional

from langchain_community.vectorstores import FAISS

from .embeddings import get_embeddings
from .llm_client import LLMResult, get_llm_client
from config.prompts import SYSTEM_PROMPT, build_generation_prompt
from config.sections import SECTIONS, SECTIONS_BY_KEY, STAGES
from config.settings import settings

logger = logging.getLogger(__name__)

# Configuration
FAISS_INDEX_PATH = settings.FAISS_INDEX_PATH
EMBEDDING_MODEL = settings.EMBEDDING_MODEL
TOP_K = settings.TOP_K_RETRIEVAL
INDEX_META_FILE = 'index_meta.json'

# Concurrent LLM calls. FastRouter publishes no fixed RPM/TPM figure (limits are
# per project/key in its dashboard); check those before raising this.
MAX_WORKERS = 4

# Characters of each earlier section shown to a stage-2 section.
PRIOR_SECTION_CHARS = 2000
# The embedder truncates at 256 tokens; longer queries only dilute.
MAX_QUERY_CHARS = 1000

NO_CONTEXT = ("NO_RETRIEVED_CONTEXT. The user's research topic was not found in the local database. "
              "You MUST generate the content based entirely on your internal academic knowledge. "
              "Maintain strict IEEE formatting and professional tone as if you had access to sources.")


@dataclass
class SectionOutcome:
    """One finished LLM call. Exactly one of result / error is set."""
    section: object
    result: Optional[LLMResult]
    error: Optional[Exception]
    duration_ms: int
    sources: list = field(default_factory=list)

    @property
    def ok(self):
        return self.error is None


class RAGPipeline:
    """
    Main RAG pipeline for academic text generation
    """

    def __init__(self):
        """
        Initialize the RAG pipeline with vector store and LLM client
        """
        logger.info("Initializing RAG pipeline")

        self.vectorstore = None
        self.index_meta = None
        self.index_status = 'missing'
        self.index_error = None

        # Load embeddings model (ONNX via fastembed, CPU only)
        logger.info("Loading embeddings: %s", EMBEDDING_MODEL)
        self.embeddings = get_embeddings()

        self._load_index()

        # Initialize LLM client
        self.llm_client = get_llm_client()

        logger.info("RAG pipeline ready (retrieval %s)", 'ON' if self.vectorstore else 'OFF')

    def _load_index(self):
        logger.info("Loading FAISS index: %s", FAISS_INDEX_PATH)
        if not (FAISS_INDEX_PATH / 'index.faiss').exists():
            logger.warning("FAISS index not found at %s. Starting in pure LLM mode (no RAG).", FAISS_INDEX_PATH)
            return

        meta_path = FAISS_INDEX_PATH / INDEX_META_FILE
        if meta_path.exists():
            self.index_meta = json.loads(meta_path.read_text(encoding='utf-8'))
            built_with = self.index_meta.get('embedding_model')
            if built_with != EMBEDDING_MODEL:
                # Vectors from another model are meaningless to this one's queries.
                self.index_status = 'model_mismatch'
                self.index_error = f'index built with {built_with}, service uses {EMBEDDING_MODEL}; re-run core/ingest.py'
                logger.error("FAISS index not loaded: %s", self.index_error)
                return
        else:
            logger.warning("%s missing; index provenance unknown (re-run core/ingest.py)", meta_path.name)

        try:
            self.vectorstore = FAISS.load_local(
                str(FAISS_INDEX_PATH),
                self.embeddings,
                allow_dangerous_deserialization=True  # our own index.pkl, built by core/ingest.py
            )
            self.index_status = 'loaded'
            logger.info("FAISS index loaded: %d chunks", self.vectorstore.index.ntotal)
        except Exception as e:
            self.index_status = 'load_failed'
            self.index_error = str(e)
            logger.warning("Failed to load FAISS index: %s", e)

    # ------------------------------------------------------------------ status

    def rag_status(self):
        """What /health/rag reports. Runs one real search to prove retrieval works."""
        status = {
            'retrieval_live': False,
            'index_status': self.index_status,
            'chunk_count': self.vectorstore.index.ntotal if self.vectorstore else 0,
            'embedding_model': EMBEDDING_MODEL,
            'top_k': TOP_K,
            'index_meta': self.index_meta,
        }
        if self.index_error:
            status['error'] = self.index_error
        if self.vectorstore:
            try:
                started = time.monotonic()
                hits = self.vectorstore.similarity_search('neural language model', k=1)
                status['probe_ms'] = int((time.monotonic() - started) * 1000)
                status['retrieval_live'] = bool(hits)
                if hits:
                    status['probe_hit'] = _source_of(hits[0])
            except Exception as e:
                status['error'] = f'probe search failed: {e}'
        return status

    # --------------------------------------------------------------- retrieval

    @staticmethod
    def section_query(questionnaire, section):
        """Search query tuned to one section: its hint plus its most relevant fields."""
        parts = [section.query_hint]
        for key in section.query_fields:
            value = questionnaire.get(key)
            if isinstance(value, str) and value.strip():
                parts.append(value.strip())
        return '. '.join(parts)[:MAX_QUERY_CHARS]

    def retrieve_for_section(self, questionnaire, section, top_k=TOP_K):
        """
        Returns (context_text, sources) for one section. Each chunk in the
        context is labelled with its paper title and page.
        """
        if not self.vectorstore:
            return NO_CONTEXT, []

        query = self.section_query(questionnaire, section)
        try:
            docs = self.vectorstore.similarity_search(query, k=top_k)
        except Exception as e:
            logger.warning("Vector search error for %s: %s", section.key, e)
            docs = []

        if not docs:
            return NO_CONTEXT, []

        blocks, sources = [], []
        for doc in docs:
            src = _source_of(doc)
            sources.append(src)
            label = src['title'] or src['source']
            blocks.append(f"[Excerpt from \"{label}\", p. {src['page']}]\n{doc.page_content}")
        return "\n\n---\n\n".join(blocks), sources

    # -------------------------------------------------------------- generation

    def _generate_one(self, questionnaire, section, context, sources, prior_sections):
        """One section's LLM call. Never raises: failures come back in the outcome."""
        user_prompt = build_generation_prompt(questionnaire, context, section.heading, prior_sections)
        started = time.monotonic()
        try:
            result = self.llm_client.complete(
                system_prompt=SYSTEM_PROMPT,
                user_prompt=user_prompt,
                max_tokens=section.max_tokens,
                temperature=0.3
            )
            error = None
        except Exception as e:
            result, error = None, e
        return SectionOutcome(section, result, error, int((time.monotonic() - started) * 1000), sources)

    def generate_sections(self, questionnaire):
        """
        Generate every section, yielding a SectionOutcome as each one finishes.

        Stage 1 sections run in parallel (MAX_WORKERS at a time); stage 2 starts
        once stage 1 is done and sees the stage-1 text it lists in `prior`;
        references run last. A failed section is yielded with its error and the
        run continues, so the caller can keep everything that succeeded.
        """
        logger.info("Starting full paper generation")

        # Retrieval is cheap and local: do all of it up front, on this thread.
        retrieved = {s.key: self.retrieve_for_section(questionnaire, s) for s in SECTIONS}
        logger.info("Retrieved context for %d sections (%d chunks)",
                    len(retrieved), sum(len(src) for _, src in retrieved.values()))

        written = {}
        pool = ThreadPoolExecutor(max_workers=MAX_WORKERS, thread_name_prefix='section')
        try:
            for stage in STAGES:
                futures = []
                for section in (s for s in SECTIONS if s.stage == stage):
                    context, sources = retrieved[section.key]
                    prior = {
                        SECTIONS_BY_KEY[k].heading: written[k][:PRIOR_SECTION_CHARS]
                        for k in section.prior if k in written
                    }
                    futures.append(pool.submit(self._generate_one, questionnaire, section, context, sources, prior))

                for future in as_completed(futures):
                    outcome = future.result()
                    if outcome.ok:
                        written[outcome.section.key] = outcome.result.text
                        logger.info("Section %s completed in %dms (%d chars)",
                                    outcome.section.key, outcome.duration_ms, len(outcome.result.text))
                    else:
                        logger.error("Section %s failed after %dms: %s",
                                     outcome.section.key, outcome.duration_ms, outcome.error)
                    yield outcome
        finally:
            # If the consumer stops early, do not start sections nobody will read.
            pool.shutdown(wait=False, cancel_futures=True)


def _source_of(doc):
    return {
        'source': doc.metadata.get('source', 'unknown'),
        'page': doc.metadata.get('page'),
        'title': doc.metadata.get('title'),
    }


def summarize_sources(outcomes):
    """(retrieved_chunks, unique sources, per-section sources) across a run."""
    per_section = {o.section.key: o.sources for o in outcomes}
    unique = []
    seen = set()
    for sources in per_section.values():
        for src in sources:
            key = (src['source'], src['page'])
            if key not in seen:
                seen.add(key)
                unique.append(src)
    total = sum(len(s) for s in per_section.values())
    return total, unique, per_section


def build_front_matter(questionnaire):
    """Title and author block, built by hand (not generated)."""
    authors = questionnaire.get('authors', [])
    # Fallback for old single-author format or empty
    if not authors:
        authors = [{
            'name': questionnaire.get('author_name', '[Author Name]'),
            'department': questionnaire.get('author_department', ''),
            'institution': questionnaire.get('author_institution', ''),
            'email': questionnaire.get('author_email', '')
        }]

    author_lines = []
    for auth in authors:
        name = auth.get('name', '')
        dept = auth.get('department', '')
        inst = auth.get('institution', '')
        email = auth.get('email', '')

        # IEEE Format: Name, Affiliation, Email, stacked
        parts = [name]
        if dept or inst:
            parts.append(f"{dept}, {inst}".strip(", "))
        if email:
            parts.append(email)

        author_lines.append("\n".join(parts))

    author_block = "\n\nAND\n\n".join(author_lines)

    return f"""
{questionnaire.get('research_topic', 'Research Paper Title').upper()}

{author_block}
""".strip()


# Singleton instance
_rag_pipeline_instance = None

def get_rag_pipeline():
    """
    Returns a singleton instance of the RAG pipeline
    """
    global _rag_pipeline_instance
    if _rag_pipeline_instance is None:
        _rag_pipeline_instance = RAGPipeline()
    return _rag_pipeline_instance
