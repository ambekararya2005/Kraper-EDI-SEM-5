'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Search, Calendar, MapPin, ExternalLink, Filter, Loader2, Award, BookOpen, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { isAxiosError } from 'axios';
import apiClient from '@/lib/api/client';
import { createClient } from '@/lib/supabase/client';

// A row of public.conferences. Every field a source did not publish is null.
interface Conference {
    id: string;
    acronym: string | null;
    name: string;
    description: string | null;
    location: string | null;
    dates_text: string | null;
    submission_deadline: string | null;
    deadline_text: string | null;
    website: string | null;
    h_index: number | null;
    impact_factor: number | null;
    source: string;
    raw: { sources?: Record<string, { url?: string }>; description_source?: string } | null;
    fetched_at: string;
}

const CONFERENCE_COLUMNS = 'id,acronym,name,description,location,dates_text,submission_deadline,deadline_text,'
    + 'website,h_index,impact_factor,source,raw,fetched_at';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;   // same as the server's refresh interval

const normalizeQuery = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean).join(' ');

const formatDeadline = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

const POPULAR_DOMAINS = ["Artificial Intelligence", "Cybersecurity", "Computer Vision", "Machine Learning", "Robotics", "IoT"];
const MONTHS = ["All", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function ConferencesPage() {
    const [searchTerm, setSearchTerm] = useState(''); // Local filter for loaded results
    const [domainQuery, setDomainQuery] = useState('Artificial Intelligence'); // API Query
    const [selectedMonth, setSelectedMonth] = useState('All');

    const [conferences, setConferences] = useState<Conference[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    // Read the shared catalogue from Supabase. Only when a topic has no rows or
    // they are older than a day is the Python service asked to refresh it.
    const readConferences = async (query: string): Promise<Conference[]> => {
        const today = new Date().toISOString().slice(0, 10);
        const { data, error: readError } = await createClient()
            .from('conferences')
            .select(CONFERENCE_COLUMNS)
            .contains('raw', { queries: [query] })
            .or(`submission_deadline.gte.${today},submission_deadline.is.null`)
            .or(`ends_on.gte.${today},ends_on.is.null`)
            .order('submission_deadline', { ascending: true, nullsFirst: false })
            .order('name');
        if (readError) throw readError;
        return (data ?? []) as unknown as Conference[];
    };

    const fetchConferences = async () => {
        const query = normalizeQuery(domainQuery);
        if (!query) return;

        setLoading(true);
        setError('');
        try {
            let rows = await readConferences(query);
            const newest = Math.max(0, ...rows.map((r) => Date.parse(r.fetched_at)));
            if (rows.length === 0 || Date.now() - newest > CACHE_TTL_MS) {
                try {
                    await apiClient.post('/conferences', { domain: domainQuery }, { timeout: 60000 });
                } catch (err: unknown) {
                    // 503: no source reachable. Show what is cached (if anything) and say so.
                    const message = isAxiosError(err) ? err.response?.data?.message : undefined;
                    if (rows.length === 0) setError(message || 'Could not refresh conferences right now.');
                }
                rows = await readConferences(query);
            }
            setConferences(rows);
        } catch (err) {
            console.error('Conference read error', err);
            setError('Could not load conferences.');
        } finally {
            setLoading(false);
        }
    };

    // Initial load
    useEffect(() => {
        fetchConferences();
    }, []);

    // Filter Logic
    const filteredConferences = conferences.filter(conf => {
        // Search Filter
        const matchesSearch = (conf.acronym ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            conf.name.toLowerCase().includes(searchTerm.toLowerCase());

        // Month Filter
        // Date format is usually "Jun 14 - Jun 19, 2026"
        let matchesMonth = true;
        if (selectedMonth !== 'All') {
            matchesMonth = (conf.dates_text ?? '').includes(selectedMonth);
        }

        return matchesSearch && matchesMonth;
    });

    return (
        <div className="min-h-screen pt-32 pb-20 px-6 flex flex-col items-center">

            {/* Header */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center mb-12 max-w-2xl"
            >
                <div className="flex items-center justify-center gap-2 mb-4">
                    <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-nebula-300 font-medium flex items-center gap-2">
                        <Calendar className="w-3 h-3" />
                        Upcoming Calls for Papers
                    </span>
                </div>
                <h1 className="text-4xl md:text-5xl font-bold text-white mb-6">
                    Find Your <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">Perfect Stage.</span>
                </h1>
                <p className="text-gray-400">
                    Real calls for papers from WikiCFP, OpenAlex and DBLP, refreshed daily. Past deadlines are hidden, and anything a source did not publish is shown as unknown.
                </p>
            </motion.div>

            {/* Search Controls */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="w-full max-w-4xl space-y-6 mb-12"
            >
                {/* Main Query Input */}
                <div className="flex flex-col md:flex-row gap-4 bg-white/5 border border-white/10 rounded-2xl p-4 backdrop-blur-md">
                    <div className="flex-1">
                        <label className="text-xs text-gray-500 mb-1.5 block ml-1">Research Domain</label>
                        <div className="flex gap-2">
                            <Input
                                value={domainQuery}
                                onChange={(e) => setDomainQuery(e.target.value)}
                                placeholder="e.g. Generative AI, Quantum Computing..."
                                className="bg-black/40 border-white/10 text-white h-11"
                                onKeyDown={(e) => e.key === 'Enter' && fetchConferences()}
                            />
                        </div>
                    </div>

                    <div className="w-full md:w-auto">
                        <label className="text-xs text-gray-500 mb-1.5 block ml-1">Action</label>
                        <Button
                            onClick={fetchConferences}
                            disabled={loading}
                            className="w-full md:w-auto h-11 bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-700 hover:to-emerald-700 text-white"
                        >
                            {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                            Scrape Conferences
                        </Button>
                    </div>
                </div>

                {/* Filters Row */}
                <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
                    {/* Popular Chips */}
                    <div className="flex gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-hide max-w-2xl">
                        {POPULAR_DOMAINS.map(domain => (
                            <button
                                key={domain}
                                onClick={() => { setDomainQuery(domain); }}
                                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${domainQuery === domain
                                    ? 'bg-white text-black border-white'
                                    : 'bg-white/5 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                                    }`}
                            >
                                {domain}
                            </button>
                        ))}
                    </div>

                    {/* Local Filters */}
                    <div className="flex gap-3 w-full md:w-auto">
                        <div className="w-32">
                            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                                <SelectTrigger className="bg-white/5 border-white/10 text-white h-9 text-xs">
                                    <SelectValue placeholder="Month" />
                                </SelectTrigger>
                                <SelectContent className="bg-[#0B0C15] border-white/10 text-white">
                                    <SelectGroup>
                                        <SelectLabel>Month</SelectLabel>
                                        {MONTHS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                                    </SelectGroup>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="relative w-full md:w-48">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
                            <input
                                type="text"
                                placeholder="Filter results..."
                                className="w-full bg-white/5 border border-white/10 rounded-md h-9 pl-9 pr-4 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-white/30"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>
                </div>
            </motion.div>

            {/* Results Grid */}
            <div className="w-full max-w-4xl">
                {loading && (
                    <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                        <Loader2 className="w-10 h-10 animate-spin mb-4 text-nebula-500" />
                        <p>Scraping global databases for {domainQuery} conferences...</p>
                    </div>
                )}

                {!loading && error && (
                    <div className="text-center text-red-400 py-12 bg-red-500/5 rounded-xl border border-red-500/10">
                        <p>{error}</p>
                    </div>
                )}

                {!loading && !error && (
                    <div className="grid grid-cols-1 gap-4">
                        {filteredConferences.map((conf, i) => (
                            <motion.div
                                key={conf.id}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.05 }}
                                className="group bg-white/5 border border-white/5 hover:border-white/20 rounded-xl p-6 transition-all hover:bg-white/10 flex flex-col md:flex-row gap-6 items-start md:items-center justify-between"
                            >
                                <div className="flex-1">
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-xl font-bold text-white group-hover:text-blue-400 transition-colors">{conf.acronym ?? conf.name}</h3>
                                        {/* Listings can lag the organisers' site (e.g. extensions, per-track deadlines). */}
                                        <Badge variant="destructive" className="bg-red-500/10 text-red-400 border-red-500/20 hover:bg-red-500/20"
                                               title={`As listed by ${conf.source}. Confirm on the conference website before planning around it.`}>
                                            {conf.submission_deadline ? `Deadline: ${formatDeadline(conf.submission_deadline)} (per ${conf.source})` : 'Deadline unknown'}
                                        </Badge>
                                    </div>
                                    <p className="text-gray-300 font-medium mb-1 line-clamp-2">{conf.name}</p>
                                    {conf.description && (
                                        <p className="text-sm text-gray-500 line-clamp-2">
                                            {conf.description}
                                            {conf.raw?.description_source === 'llm' && <span className="ml-1 text-xs text-gray-600">(AI-written summary)</span>}
                                        </p>
                                    )}

                                    <div className="flex flex-wrap gap-4 mt-3 text-sm text-gray-400">
                                        <span className="flex items-center gap-1.5 bg-white/5 px-2 py-1 rounded-md">
                                            <Calendar className="w-3.5 h-3.5 text-blue-400" /> {conf.dates_text ?? 'Dates unknown'}
                                        </span>
                                        <span className="flex items-center gap-1.5 bg-white/5 px-2 py-1 rounded-md">
                                            <MapPin className="w-3.5 h-3.5 text-emerald-400" /> {conf.location ?? 'Location unknown'}
                                        </span>
                                        {conf.website && (
                                            <a href={conf.website} target="_blank" rel="noopener noreferrer"
                                               className="flex items-center gap-1.5 bg-white/5 px-2 py-1 rounded-md hover:text-white">
                                                <ExternalLink className="w-3.5 h-3.5" /> Website
                                            </a>
                                        )}
                                    </div>
                                </div>

                                <div className="flex flex-row md:flex-col gap-3 min-w-[140px] border-t md:border-t-0 md:border-l border-white/10 pt-4 md:pt-0 md:pl-6 w-full md:w-auto">
                                    <div className="flex items-center gap-2" title="Only shown when a source publishes it">
                                        <div className="w-8 h-8 rounded-full bg-purple-500/10 flex items-center justify-center text-purple-400">
                                            <Award className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <p className="text-xs text-gray-500">Impact Factor</p>
                                            <p className="text-sm font-bold text-white">{conf.impact_factor ?? 'Unknown'}</p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2" title="Where this listing came from">
                                        <div className="w-8 h-8 rounded-full bg-indigo-500/10 flex items-center justify-center text-indigo-400">
                                            <BookOpen className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <p className="text-xs text-gray-500">Source</p>
                                            {conf.raw?.sources?.wikicfp?.url ? (
                                                <a href={conf.raw.sources.wikicfp.url} target="_blank" rel="noopener noreferrer"
                                                   className="text-sm font-bold text-white hover:text-indigo-300">{conf.source}</a>
                                            ) : (
                                                <p className="text-sm font-bold text-white">{conf.source}</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                )}

                {!loading && !error && filteredConferences.length === 0 && (
                    <div className="text-center text-gray-500 py-12">
                        <Filter className="w-12 h-12 mx-auto mb-4 opacity-20" />
                        <p>No conferences found matching your filters.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
