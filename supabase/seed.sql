-- ============================================================================
-- Kraper :: seed data
-- ============================================================================
-- Run after the migrations. Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Plan limits (-1 = unlimited)
-- ---------------------------------------------------------------------------
insert into public.plan_limits (
  tier, label,
  monthly_paper_generations, monthly_section_regenerations, monthly_conference_searches,
  max_saved_papers, max_authors_per_paper,
  allows_docx_export, allows_pdf_export, allows_latex_export
) values
  ('free',        'Free',        3,  20,  25,  5, 4, true, true, false),
  ('pro',         'Pro',        50, 500, 500, 100, 10, true, true, true),
  ('institution', 'Institution', -1,  -1,  -1,  -1, 25, true, true, true)
on conflict (tier) do update set
  label                         = excluded.label,
  monthly_paper_generations     = excluded.monthly_paper_generations,
  monthly_section_regenerations = excluded.monthly_section_regenerations,
  monthly_conference_searches   = excluded.monthly_conference_searches,
  max_saved_papers              = excluded.max_saved_papers,
  max_authors_per_paper         = excluded.max_authors_per_paper,
  allows_docx_export            = excluded.allows_docx_export,
  allows_pdf_export             = excluded.allows_pdf_export,
  allows_latex_export           = excluded.allows_latex_export;

-- ---------------------------------------------------------------------------
-- Conference catalogue fallback rows
-- ---------------------------------------------------------------------------
-- Mirrors _get_fallback_conferences() in rag_service/core/conference_scraper.py
-- so the Conference Finder still returns something when every scrape tier fails.
-- The scraper should UPSERT on external_id as it discovers fresher data.
-- ---------------------------------------------------------------------------
insert into public.conferences (
  external_id, acronym, name, domain, location, dates_text, deadline_text, website, ranking, source
) values
  ('conf_cvpr_2026',   'CVPR 2026',   'IEEE/CVF Conference on Computer Vision and Pattern Recognition',
   'Computer Vision',       'TBA', 'June 2026',     'November 2025', 'https://cvpr.thecvf.com',   'CORE A*', 'seed'),
  ('conf_neurips_2025','NeurIPS 2025','Conference on Neural Information Processing Systems',
   'Machine Learning',      'TBA', 'December 2025', 'May 2025',      'https://neurips.cc',        'CORE A*', 'seed'),
  ('conf_icml_2026',   'ICML 2026',   'International Conference on Machine Learning',
   'Machine Learning',      'TBA', 'July 2026',     'January 2026',  'https://icml.cc',           'CORE A*', 'seed'),
  ('conf_aaai_2026',   'AAAI 2026',   'AAAI Conference on Artificial Intelligence',
   'Artificial Intelligence','TBA','February 2026', 'August 2025',   'https://aaai.org',          'CORE A*', 'seed'),
  ('conf_iclr_2026',   'ICLR 2026',   'International Conference on Learning Representations',
   'Deep Learning',         'TBA', 'May 2026',      'October 2025',  'https://iclr.cc',           'CORE A*', 'seed')
on conflict (external_id) do nothing;

-- ---------------------------------------------------------------------------
-- Canonical section keys
-- ---------------------------------------------------------------------------
-- Reference only — the app creates paper_sections rows per paper. Keep this list
-- in sync with sections_to_generate in rag_service/core/rag_pipeline.py.
--
--   0  abstract                      Abstract
--   1  keywords                      Keywords
--   2  introduction                  I. INTRODUCTION
--   3  related_work                  II. RELATED WORK
--   4  problem_formulation           III. PROBLEM FORMULATION
--   5  methodology                   IV. METHODOLOGY
--   6  experimental_setup            V. EXPERIMENTAL SETUP
--   7  results_and_discussion        VI. RESULTS AND DISCUSSION
--   8  system_architecture           VII. SYSTEM ARCHITECTURE
--   9  limitations_and_future_scope  VIII. LIMITATIONS AND FUTURE SCOPE
--  10  conclusion                    IX. CONCLUSION
--  11  references                    REFERENCES
-- ---------------------------------------------------------------------------
