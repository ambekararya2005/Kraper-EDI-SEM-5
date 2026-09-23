"""
The twelve paper sections, in the order they are generated and displayed.

Single source of truth for the generator (core/rag_pipeline.py) and the data
layer (core/db.py). `key` is what lands in paper_sections.section_key, so it must
satisfy the schema's slug check: ^[a-z0-9_]+$. `heading` is what the prompts,
the API response and the reader see. display_order is the tuple index (0-11).
"""

import re
from typing import NamedTuple


class Section(NamedTuple):
    key: str
    heading: str
    max_tokens: int


SECTIONS = (
    # Front matter (title/author block is built by hand, not generated)
    Section('abstract', 'Abstract', 800),
    Section('keywords', 'Keywords', 800),

    # Main body
    Section('introduction', 'Introduction', 1500),
    Section('related_work', 'Related Work', 800),
    Section('problem_formulation', 'Problem Formulation', 800),                    # equations here
    Section('methodology', 'Methodology', 1500),
    Section('experimental_setup', 'Experimental Setup', 800),                      # critical for reviewers
    Section('results_and_discussion', 'Results and Discussion', 1500),
    Section('system_architecture', 'System Architecture', 800),                    # optional, after results
    Section('limitations_and_future_scope', 'Limitations and Future Scope', 800),
    Section('conclusion', 'Conclusion', 800),

    # Back matter
    Section('references', 'References', 800),
)

SECTION_KEYS = tuple(s.key for s in SECTIONS)
SECTION_ORDER = {s.key: i for i, s in enumerate(SECTIONS)}

_SLUG = re.compile(r'^[a-z0-9_]+$')
assert all(_SLUG.match(k) for k in SECTION_KEYS), 'section keys must match paper_sections_key_slug'
assert len(set(SECTION_KEYS)) == len(SECTION_KEYS), 'section keys must be unique'
