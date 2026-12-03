'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { isAxiosError } from 'axios';
import { BookOpen, ChevronDown, ExternalLink, FileText, Info, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { paperApi } from '@/lib/api/client';
import type { MatchVerdict, PlagiarismMatch, PlagiarismReport, PlagiarismSection, PlagiarismSource } from '@/lib/types';

const VERDICTS: Record<MatchVerdict, { label: string; hint: string; mark: string; dot: string; flagged: boolean }> = {
    uncited_copy: {
        label: 'Uncited copy',
        hint: 'Copied word for word and the source is not cited here. Rewrite it or quote and cite it.',
        mark: 'bg-red-500/25 border-b-2 border-red-400',
        dot: 'bg-red-400',
        flagged: true,
    },
    needs_quotes: {
        label: 'Needs quotation marks',
        hint: 'The source is cited, but this text is copied word for word. Put it in quotation marks or rephrase it.',
        mark: 'bg-amber-400/25 border-b-2 border-amber-300',
        dot: 'bg-amber-300',
        flagged: true,
    },
    uncited_paraphrase: {
        label: 'Uncited paraphrase',
        hint: 'Same meaning as the source in different words, without citing it. Add the citation.',
        mark: 'bg-nebula-500/35 border-b-2 border-nebula-400',
        dot: 'bg-nebula-400',
        flagged: true,
    },
    cited_paraphrase: {
        label: 'Cited paraphrase',
        hint: 'Close to the source in meaning and the source is cited. This is acceptable.',
        mark: 'bg-emerald-500/15 border-b border-emerald-400/60',
        dot: 'bg-emerald-400',
        flagged: false,
    },
    quoted: {
        label: 'Quoted',
        hint: 'Copied text inside quotation marks. Acceptable when the source is cited.',
        mark: 'bg-sky-500/15 border-b border-sky-400/60',
        dot: 'bg-sky-400',
        flagged: false,
    },
};

function band(pct: number) {
    if (pct < 15) return { text: 'text-emerald-400', stroke: '#34d399', label: 'Low similarity' };
    if (pct < 30) return { text: 'text-amber-300', stroke: '#fcd34d', label: 'Moderate similarity' };
    return { text: 'text-red-400', stroke: '#f87171', label: 'High similarity' };
}

function ScoreRing({ value }: { value: number }) {
    const r = 52;
    const c = 2 * Math.PI * r;
    const b = band(value);
    return (
        <div className="relative w-36 h-36 shrink-0">
            <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
                <motion.circle
                    cx="60" cy="60" r={r} fill="none" stroke={b.stroke} strokeWidth="8" strokeLinecap="round"
                    strokeDasharray={c}
                    initial={{ strokeDashoffset: c }}
                    animate={{ strokeDashoffset: c * (1 - Math.min(value, 100) / 100) }}
                    transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
                    style={{ filter: `drop-shadow(0 0 8px ${b.stroke}55)` }}
                />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={`text-3xl font-bold ${b.text}`}>{value}%</span>
                <span className="text-[10px] uppercase tracking-wider text-gray-500">similarity</span>
            </div>
        </div>
    );
}

function Stat({ label, value, hint, accent }: { label: string; value: string; hint: string; accent: string }) {
    return (
        <div className="bg-white/5 border border-white/10 rounded-lg p-3" title={hint}>
            <div className="text-[10px] uppercase tracking-wider text-gray-500">{label}</div>
            <div className={`text-xl font-bold mt-1 ${accent}`}>{value}</div>
        </div>
    );
}

function sourceLabel(src?: PlagiarismSource) {
    if (!src) return 'Unknown source';
    return src.title || src.file || src.id;
}

/** The section text with each match wrapped in a clickable highlight. */
function HighlightedText({ section, selected, onSelect }: {
    section: PlagiarismSection;
    selected: PlagiarismMatch | null;
    onSelect: (m: PlagiarismMatch) => void;
}) {
    const parts: React.ReactNode[] = [];
    let cursor = 0;
    [...section.matches].sort((a, b) => a.start - b.start).forEach((m, i) => {
        const start = Math.max(m.start, cursor);
        if (start >= m.end) return;
        if (start > cursor) parts.push(section.content.slice(cursor, start));
        const v = VERDICTS[m.verdict];
        parts.push(
            <mark
                key={i}
                onClick={() => onSelect(m)}
                title={`${v.label}${m.similarity ? ` · similarity ${m.similarity}` : ''}`}
                className={`${v.mark} text-gray-100 rounded-sm px-0.5 cursor-pointer transition-all hover:brightness-125 ${selected === m ? 'ring-1 ring-white/60' : ''}`}
            >
                {section.content.slice(start, m.end)}
            </mark>
        );
        cursor = m.end;
    });
    if (cursor < section.content.length) parts.push(section.content.slice(cursor));
    return <div className="text-sm leading-relaxed text-gray-300 whitespace-pre-wrap font-serif">{parts}</div>;
}

function SectionCard({ section, sources }: { section: PlagiarismSection; sources: Map<string, PlagiarismSource> }) {
    const [open, setOpen] = useState(section.flagged > 0);
    const [selected, setSelected] = useState<PlagiarismMatch | null>(null);
    const b = band(section.similarity);
    const src = selected ? sources.get(selected.source_id) : undefined;

    return (
        <div className="bg-white/5 border border-white/10 rounded-lg overflow-hidden">
            <button onClick={() => setOpen(!open)} className="w-full flex items-center gap-4 p-4 text-left hover:bg-white/[0.03] transition-colors">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                        <span className="font-medium text-white truncate">{section.heading}</span>
                        {section.flagged > 0 && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/20">
                                {section.flagged}% needs attention
                            </span>
                        )}
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-white/5 overflow-hidden flex">
                        <div className="h-full bg-red-400/80" style={{ width: `${section.verbatim}%` }} />
                        <div className="h-full bg-nebula-400/80" style={{ width: `${section.paraphrase}%` }} />
                    </div>
                </div>
                <div className="text-right shrink-0">
                    <div className={`text-lg font-bold ${b.text}`}>{section.similarity}%</div>
                    <div className="text-[10px] text-gray-500">{section.words} words · {section.matches.length} match{section.matches.length === 1 ? '' : 'es'}</div>
                </div>
                <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence initial={false}>
                {open && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                    >
                        <div className="px-4 pb-4 space-y-4 border-t border-white/5 pt-4">
                            {section.matches.length === 0 ? (
                                <p className="text-sm text-emerald-400/80 flex items-center gap-2">
                                    <ShieldCheck className="w-4 h-4" /> No matching text found in this section.
                                </p>
                            ) : (
                                <p className="text-xs text-gray-500">Click a highlight to see the source it matches.</p>
                            )}
                            <div className="bg-black/30 rounded-lg p-4 border border-white/5 max-h-96 overflow-auto scrollbar-thin scrollbar-thumb-white/10">
                                <HighlightedText section={section} selected={selected} onSelect={setSelected} />
                            </div>

                            <AnimatePresence mode="wait">
                                {selected && (
                                    <motion.div
                                        key={`${selected.start}-${selected.end}`}
                                        initial={{ opacity: 0, y: 6 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0 }}
                                        className="rounded-lg border border-white/10 bg-[#141414] p-4 space-y-3"
                                    >
                                        <div className="flex items-center gap-2 text-sm">
                                            <span className={`w-2 h-2 rounded-full ${VERDICTS[selected.verdict].dot}`} />
                                            <span className="font-semibold text-white">{VERDICTS[selected.verdict].label}</span>
                                            <span className="text-gray-500">
                                                · {selected.type === 'verbatim'
                                                    ? `${selected.words} identical words`
                                                    : `meaning similarity ${selected.similarity}, ${Math.round((selected.lexical ?? 0) * 100)}% shared key terms`
                                                      + (selected.paraphrase_score != null ? `, paraphrase model ${Math.round(selected.paraphrase_score * 100)}%` : '')}
                                            </span>
                                        </div>
                                        <p className="text-xs text-gray-400">{VERDICTS[selected.verdict].hint}</p>
                                        <div className="text-xs text-gray-400 flex items-center gap-2">
                                            {src?.kind === 'literature' ? <BookOpen className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                                            <span className="text-gray-200">{sourceLabel(src)}</span>
                                            {selected.page ? <span>· p. {selected.page}</span> : null}
                                            {src?.doi && (
                                                <a href={`https://doi.org/${src.doi}`} target="_blank" rel="noreferrer" className="text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1">
                                                    DOI <ExternalLink className="w-3 h-3" />
                                                </a>
                                            )}
                                        </div>
                                        <blockquote className="text-sm text-gray-300 border-l-2 border-indigo-500/60 pl-3 italic font-serif">
                                            {selected.source_text}
                                        </blockquote>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default function OriginalityReport({ paperId }: { paperId: string | null }) {
    const [report, setReport] = useState<PlagiarismReport | null>(null);
    // Mounted with key={paperId}, so a different paper starts from fresh state.
    const [loading, setLoading] = useState(Boolean(paperId));
    const [running, setRunning] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!paperId) return;
        let cancelled = false;
        paperApi.latestPlagiarismReport(paperId)
            .then((r) => { if (!cancelled) setReport(r); })
            .catch(() => { /* no stored report: show the empty state */ })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [paperId]);

    const runCheck = async () => {
        if (!paperId) return;
        setRunning(true);
        setError(null);
        try {
            setReport(await paperApi.checkPlagiarism(paperId));
        } catch (err: unknown) {
            setError(isAxiosError(err) ? err.response?.data?.message || err.message : 'The originality check failed.');
        } finally {
            setRunning(false);
        }
    };

    const sources = useMemo(() => new Map((report?.sources ?? []).map((s) => [s.id, s])), [report]);

    if (!paperId) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-center p-8">
                <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4">
                    <ShieldCheck className="w-8 h-8 text-indigo-400" />
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Originality Check</h3>
                <p className="text-gray-400 max-w-md">Generate the paper first. The check runs on the saved paper.</p>
            </div>
        );
    }

    if (running || loading) {
        return (
            <div className="flex flex-col items-center justify-center h-full">
                <div className="relative w-32 h-32 mb-8">
                    <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
                        className="absolute inset-0 rounded-full border border-white/5 border-t-nebula-500 shadow-[0_0_30px_rgba(99,102,241,0.2)]"
                    />
                    <motion.div
                        animate={{ rotate: -360 }}
                        transition={{ duration: 5, repeat: Infinity, ease: 'linear' }}
                        className="absolute inset-4 rounded-full border border-white/5 border-b-purple-500 shadow-[0_0_30px_rgba(168,85,247,0.2)]"
                    />
                    <div className="absolute inset-0 flex items-center justify-center">
                        <ShieldCheck className="w-8 h-8 text-indigo-300" />
                    </div>
                </div>
                <p className="text-lg font-medium text-white mb-2">{running ? 'Checking originality' : 'Loading last report'}</p>
                {running && (
                    <p className="text-sm text-dust text-center max-w-sm">
                        Fingerprinting every 8-word sequence, aligning copied spans, then comparing sentence meanings…
                    </p>
                )}
            </div>
        );
    }

    if (!report) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-center p-8">
                <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4">
                    <ShieldCheck className="w-8 h-8 text-indigo-400" />
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Originality Check</h3>
                <p className="text-gray-400 max-w-md mb-6">
                    Compares every section with the research corpus and the literature the paper was written from: word-for-word copying,
                    the exact copied spans, and reworded passages. Citations decide what is acceptable.
                </p>
                {error && <p className="text-sm text-red-400 mb-4">{error}</p>}
                <Button onClick={runCheck} className="bg-indigo-600 hover:bg-indigo-700 gap-2">
                    <ShieldCheck className="w-4 h-4" /> Run originality check
                </Button>
            </div>
        );
    }

    const s = report.summary;
    const b = band(s.similarity);
    const flaggedCount = (Object.entries(s.verdicts) as [MatchVerdict, number][])
        .filter(([v]) => VERDICTS[v]?.flagged).reduce((n, [, c]) => n + c, 0);

    return (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-6 pb-8">
            {/* Summary */}
            <div className="bg-white/5 border border-white/10 rounded-xl p-6">
                <div className="flex items-center gap-6">
                    <ScoreRing value={s.similarity} />
                    <div className="flex-1 space-y-4">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <div className={`flex items-center gap-2 font-semibold ${b.text}`}>
                                    {s.flagged > 0 ? <ShieldAlert className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                                    {b.label}
                                </div>
                                <p className="text-xs text-gray-500 mt-1">
                                    {s.words} words in {s.sections_checked} sections · checked {new Date(report.checked_at).toLocaleString()}
                                </p>
                            </div>
                            <Button variant="outline" size="sm" onClick={runCheck} className="gap-2 bg-white/5 border-white/10 hover:bg-white/10 text-white">
                                <RefreshCw className="w-4 h-4" /> Re-check
                            </Button>
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                            <Stat label="Verbatim" value={`${s.verbatim}%`} accent="text-red-300"
                                hint={`Words in runs of ${report.thresholds.min_span_words}+ identical words`} />
                            <Stat label="Paraphrase" value={`${s.paraphrase}%`} accent="text-nebula-400"
                                hint={`Sentences with meaning similarity ≥ ${report.thresholds.paraphrase_similarity} that share ≥ ${Math.round(report.thresholds.paraphrase_lexical * 100)}% of their key terms with the source`
                                    + (report.thresholds.cross_encoder ? `, or that the paraphrase model rates ≥ ${Math.round(report.thresholds.cross_encoder_threshold * 100)}%` : '')} />
                            <Stat label="Needs attention" value={`${s.flagged}%`} accent={s.flagged > 0 ? 'text-amber-300' : 'text-emerald-400'}
                                hint={`${flaggedCount} match(es) that are uncited or unquoted`} />
                        </div>
                    </div>
                </div>
                {error && <p className="text-sm text-red-400 mt-4">{error}</p>}
            </div>

            {report.notes.length > 0 && (
                <div className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200 flex gap-2">
                    <Info className="w-4 h-4 shrink-0" />
                    <div className="space-y-1">{report.notes.map((n) => <p key={n}>{n}</p>)}</div>
                </div>
            )}

            {/* Legend */}
            <div className="flex flex-wrap gap-3">
                {(Object.keys(VERDICTS) as MatchVerdict[]).map((v) => (
                    <div key={v} className="flex items-center gap-1.5 text-xs text-gray-400" title={VERDICTS[v].hint}>
                        <span className={`w-2 h-2 rounded-full ${VERDICTS[v].dot}`} />
                        {VERDICTS[v].label}
                        {s.verdicts[v] ? <span className="text-gray-600">({s.verdicts[v]})</span> : null}
                    </div>
                ))}
            </div>

            {/* Sources */}
            {report.sources.length > 0 && (
                <div className="space-y-3">
                    <h3 className="text-xs uppercase tracking-wider text-gray-400 font-bold flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                        Matched sources
                    </h3>
                    <div className="space-y-2">
                        {report.sources.map((src) => (
                            <div key={src.id} className="flex items-center gap-3 bg-black/20 border border-white/5 rounded-lg p-3 hover:border-white/10 transition-colors">
                                {src.kind === 'literature'
                                    ? <BookOpen className="w-4 h-4 text-indigo-400 shrink-0" />
                                    : <FileText className="w-4 h-4 text-indigo-400 shrink-0" />}
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm text-gray-200 truncate">{sourceLabel(src)}</div>
                                    <div className="text-[11px] text-gray-500">
                                        {src.kind === 'literature' ? 'Literature abstract' : 'Corpus paper'}
                                        {src.pages.length > 0 && ` · p. ${src.pages.join(', ')}`}
                                        {` · ${src.matches} match${src.matches === 1 ? '' : 'es'}`}
                                    </div>
                                </div>
                                <div className="text-right shrink-0">
                                    <div className="text-sm font-semibold text-white">{src.words} words</div>
                                    <div className="text-[11px] text-gray-500" title={`Share of the paper's ${report.thresholds.shingle_words}-word sequences also found in this source`}>
                                        {src.shingle_overlap}% 8-word overlap
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Sections */}
            <div className="space-y-3">
                <h3 className="text-xs uppercase tracking-wider text-gray-400 font-bold flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                    Sections
                </h3>
                {report.sections.map((section) => (
                    <SectionCard key={`${report.checked_at}-${section.section_key}`} section={section} sources={sources} />
                ))}
                {report.skipped.length > 0 && (
                    <p className="text-xs text-gray-600">
                        Not checked: {report.skipped.map((x) => `${x.heading || x.section_key} (${x.reason})`).join(', ')}.
                    </p>
                )}
            </div>
        </motion.div>
    );
}
