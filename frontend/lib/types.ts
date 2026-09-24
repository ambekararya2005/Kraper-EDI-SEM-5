// Research Paper Types
export type ResearchType = 'Experimental/Empirical' | 'Design/Implementation' | 'Theoretical/Conceptual' | 'Simulation-based' | 'Hypothetical/Proposed' | 'Survey/Review';
export type CompletionStatus = 'Completed' | 'Hypothetical' | 'Partially complete';

export interface QuestionnaireInputs {
    // --- Author Info (not a question) ---
    authors: Array<{
        name: string;
        email: string;
        department: string;
        institution: string;
    }>;

    // Step 1: Your work
    research_topic: string;
    domain: string;                     // auto-suggested from research_topic, editable
    research_type: ResearchType;        // work type, row 1
    completion_status: CompletionStatus; // work type, row 2
    problem_statement: string;          // problem_importance + specific_problem
    contribution: string;               // key_contribution

    // Step 2: How you did it
    approach: string;                   // approach_overview + system_workflow + algorithms
    data_and_tools: string;             // dataset_details + tools_used
    baselines: string;                  // comparison_baselines + related_approaches

    // Step 3: What you found
    results: string;                    // key_results + quantitative_results (expected outcomes if hypothetical)
    interpretation: string;             // result_interpretation + comparison_analysis
    limitations_and_future: string;     // current_limitations + future_work

    // Advanced (optional)
    formal_problem_def?: string;
    ethical_considerations?: string;
    special_requirements?: string;
}

// Fields the backend derives from the answers above (rag_service/core/input_expansion.py).
export const EXPANDED_FIELD_KEYS = [
    'problem_importance', 'specific_problem', 'background_info', 'objectives',
    'approach_overview', 'system_workflow', 'algorithms', 'architecture_details',
    'dataset_details', 'tools_used',
    'related_approaches', 'comparison_baselines', 'prior_limitations', 'validation_method',
    'key_results', 'quantitative_results', 'result_interpretation', 'comparison_analysis',
    'current_limitations', 'future_work', 'conclusion_summary',
] as const;

export type ExpandedFieldKey = typeof EXPANDED_FIELD_KEYS[number];
export type ExpandedFields = Record<ExpandedFieldKey, string>;

export interface ExpansionResult {
    fields: ExpandedFields;
    removed: Array<{ field: string; sentence: string; unsupported: string[] }>;
    restored: Array<{ field: string; sentence: string; from: string }>;
}

// Cached expansion, keyed by a hash of the answers it was derived from.
export interface CachedExpansion extends ExpansionResult {
    sourceHash: string;
}

export interface GeneratedPaper {
    'Title and Author': string;
    'Abstract': string;
    'Introduction': string;
    'Literature Review': string;
    'Related Work': string;
    'Problem Formulation': string;
    'Methodology': string;
    'System Architecture': string;
    'Results and Discussion': string;
    'Limitations and Future Scope': string;
    'References': string;
}

export interface PaperMetadata {
    processing_time_ms: number;
    model_used: string;
    timestamp: string;
}

export interface GenerationResponse {
    success: boolean;
    data: {
        generated_text: GeneratedPaper;
        metadata: PaperMetadata;
        paper_id?: string;
    };
}

// POST /papers/<id>/format: the server-rendered LaTeX (single source of truth).
export interface FormatResponse {
    latex: string;
    mode: string;
    figures: { latex_path: string; file_name: string; url: string | null }[];
    warnings: string[];
}

export type FormattingMode = 'IEEE' | 'Springer';

export interface PaperState {
    inputs: Partial<QuestionnaireInputs>;
    generatedSections: Partial<GeneratedPaper>;
    formattingMode: FormattingMode;
    isGenerating: boolean;
    currentPhase: number;
    totalPhases: number;
    error: string | null;
}
