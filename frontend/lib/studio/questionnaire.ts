import type { ExpandedFieldKey, QuestionnaireInputs } from '@/lib/types';

type Inputs = Partial<QuestionnaireInputs>;

// How the expansion review screen groups and labels the derived fields.
export const EXPANDED_FIELD_GROUPS: Array<{ title: string; fields: Array<[ExpandedFieldKey, string]> }> = [
    {
        title: 'Problem',
        fields: [
            ['background_info', 'Background'],
            ['problem_importance', 'Why it matters'],
            ['specific_problem', 'Specific problem'],
            ['objectives', 'Objectives'],
        ],
    },
    {
        title: 'Method',
        fields: [
            ['approach_overview', 'Approach overview'],
            ['system_workflow', 'Workflow'],
            ['algorithms', 'Algorithms'],
            ['architecture_details', 'Architecture'],
            ['dataset_details', 'Dataset'],
            ['tools_used', 'Tools'],
            ['validation_method', 'Validation'],
        ],
    },
    {
        title: 'Related work',
        fields: [
            ['related_approaches', 'Related approaches'],
            ['prior_limitations', 'Limitations of prior work'],
            ['comparison_baselines', 'Baselines compared against'],
        ],
    },
    {
        title: 'Results',
        fields: [
            ['key_results', 'Key results'],
            ['quantitative_results', 'Quantitative results'],
            ['result_interpretation', 'Interpretation'],
            ['comparison_analysis', 'Comparison with baselines'],
        ],
    },
    {
        title: 'Conclusion',
        fields: [
            ['current_limitations', 'Limitations'],
            ['future_work', 'Future work'],
            ['conclusion_summary', 'Summary'],
        ],
    },
];

// Pre-filled into the Approach textarea. The labels must match APPROACH_LABELS
// in rag_service/core/input_expansion.py, which splits on them verbatim.
export const APPROACH_TEMPLATE = 'Overview:\n\n\nWorkflow (input → output):\n\n\nAlgorithms & why:\n';

const TEMPLATE_LABEL_RE = /^\s*(overview|workflow[^:\n]*|algorithms?[^:\n]*)\s*:\s*$/gim;

/** Text with the Approach sub-prompt labels removed; empty if only the template is there. */
export const stripApproachTemplate = (text = '') => text.replace(TEMPLATE_LABEL_RE, '').trim();

/** Results are expectations, not measurements. */
export const isHypothetical = (inputs: Inputs) =>
    inputs.completion_status === 'Hypothetical' || inputs.research_type === 'Hypothetical/Proposed';

// Application areas first, so "phishing detection with a neural network" lands
// in Cybersecurity rather than Machine Learning. Method areas are the fallback.
const AREA_DOMAINS: Array<[string, RegExp]> = [
    ['Cybersecurity', /phishing|malware|intrusion|cyber|security|attack|encrypt|cryptograph|authentication|fraud|spam|vulnerab/],
    ['Healthcare / Biomedical Engineering', /medical|health|disease|patient|clinical|cancer|diagnos|\becg\b|\beeg\b|\bmri\b|x-ray|drug|biomedical/],
    ['Computer Vision', /image|\bvision|video|object detection|segmentation|\bfac(e|ial)\b|camera|visual/],
    ['Natural Language Processing', /natural language|\bnlp\b|\btext|sentiment|translation|chatbot|language model|speech|summari[sz]/],
    ['Internet of Things', /\biot\b|internet of things|sensor|embedded|smart home|wearable/],
    ['Computer Networks', /network|\b5g\b|routing|wireless|\bsdn\b|protocol|bandwidth|packet/],
    ['Robotics', /robot|drone|\buav\b|autonomous vehicle|navigation/],
    ['Blockchain', /blockchain|smart contract|cryptocurrenc/],
    ['Finance / FinTech', /stock|financ|trading|credit|\bbank|loan/],
    ['Energy Systems', /energy|solar|battery|power grid|smart grid|renewable/],
    ['Agriculture', /\bcrop|agricultur|\bfarm|\bsoil\b|plant disease/],
    ['Education Technology', /student|education|e-learning|learning management/],
];
const METHOD_DOMAINS: Array<[string, RegExp]> = [
    ['Machine Learning', /machine learning|deep learning|neural|\bcnn\b|\blstm\b|transformer|classif|regression|reinforcement|\bgan\b/],
    ['Data Science', /data analy|analytics|big data|visuali[sz]ation|clustering|data mining/],
    ['Software Engineering', /software|testing|microservice|devops|\bapi\b/],
];

/** Best-guess research domain from the topic line; '' if nothing matches. */
export function suggestDomain(topic = ''): string {
    // "neural network" is a method, not the Computer Networks area.
    const text = topic.toLowerCase().replace(/neural networks?/g, 'neural');
    for (const [domain, re] of [...AREA_DOMAINS, ...METHOD_DOMAINS]) {
        if (re.test(text)) return domain;
    }
    return '';
}

const filled = (v?: string) => Boolean(v && v.trim());

/** Human-readable list of what still blocks the given step (0-2). */
export function missingForStep(step: number, inputs: Inputs): string[] {
    const missing: string[] = [];
    if (step === 0) {
        if (!filled(inputs.research_topic)) missing.push('Research topic');
        if (!filled(inputs.domain)) missing.push('Domain');
        if (!inputs.research_type) missing.push('Type of work: research type');
        if (!inputs.completion_status) missing.push('Type of work: completion status');
        if (!filled(inputs.problem_statement)) missing.push('Problem');
        if (!filled(inputs.contribution)) missing.push('Main contribution');
    } else if (step === 1) {
        if (!stripApproachTemplate(inputs.approach)) missing.push('Approach');
        if (!filled(inputs.data_and_tools)) missing.push('Data and tools');
        if (!filled(inputs.baselines)) missing.push('Baselines and related work');
    } else if (step === 2) {
        if (!filled(inputs.results)) {
            missing.push(isHypothetical(inputs) ? 'Expected outcomes' : 'Results');
        } else if (!isHypothetical(inputs) && !/\d/.test(inputs.results!)) {
            missing.push('Results: include at least one number (e.g. accuracy, latency, error rate)');
        }
        if (!filled(inputs.interpretation)) missing.push('Interpretation');
        if (!filled(inputs.limitations_and_future)) missing.push('Limitations and future work');
    }
    return missing;
}

// The answers an expansion is derived from (authors don't affect it).
export const FORM_FIELDS = [
    'domain', 'research_topic', 'research_type', 'completion_status',
    'problem_statement', 'contribution', 'approach', 'data_and_tools', 'baselines',
    'results', 'interpretation', 'limitations_and_future',
    'formal_problem_def', 'ethical_considerations', 'special_requirements',
] as const;

export type FormAnswers = Record<(typeof FORM_FIELDS)[number], string>;

export function formAnswers(inputs: Inputs): FormAnswers {
    return Object.fromEntries(FORM_FIELDS.map((k) => [k, (inputs[k] as string | undefined) ?? ''])) as FormAnswers;
}

/** Stable SHA-256 of the answers, used to tell whether a cached expansion is still valid. */
export async function answersHash(inputs: Inputs): Promise<string> {
    const json = JSON.stringify(formAnswers(inputs));
    if (typeof crypto === 'undefined' || !crypto.subtle) return json;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json));
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Convert a draft saved by the old 8-phase form into the new fields, so a
 * returning user doesn't lose what they typed.
 */
type LegacyInputs = Partial<Record<string, string>> & Pick<Inputs, 'authors' | 'research_type' | 'completion_status'>;

export function migrateLegacyInputs(old: LegacyInputs): Inputs {
    const join = (...parts: Array<string | undefined>) => parts.filter(filled).map((p) => p!.trim()).join('\n\n');
    const labelled = (pairs: Array<[string, string | undefined]>) =>
        pairs.filter(([, v]) => filled(v)).map(([label, v]) => `${label}:\n${v!.trim()}`).join('\n\n');

    return {
        authors: old.authors,
        research_topic: old.research_topic,
        domain: old.domain,
        research_type: old.research_type,
        completion_status: old.completion_status,
        problem_statement: old.problem_statement ?? join(old.problem_importance, old.specific_problem),
        contribution: old.contribution ?? old.key_contribution,
        approach: old.approach ?? labelled([
            ['Overview', old.approach_overview],
            ['Workflow (input → output)', old.system_workflow],
            ['Algorithms & why', old.algorithms],
        ]),
        data_and_tools: old.data_and_tools ?? join(old.dataset_details, old.tools_used),
        baselines: old.baselines ?? join(old.comparison_baselines, old.related_approaches),
        results: old.results ?? join(old.key_results, old.quantitative_results),
        interpretation: old.interpretation ?? join(old.result_interpretation, old.comparison_analysis),
        limitations_and_future: old.limitations_and_future ?? join(old.current_limitations, old.future_work),
        formal_problem_def: old.formal_problem_def,
        ethical_considerations: old.ethical_considerations,
        special_requirements: old.special_requirements,
    };
}
