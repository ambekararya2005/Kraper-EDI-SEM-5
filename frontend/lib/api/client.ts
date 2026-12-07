import axios from 'axios';
import type { QuestionnaireInputs, GenerationResponse, ExpandedFields, ExpansionResult, FormatResponse, PlagiarismReport } from '@/lib/types';
import type { FormAnswers } from '@/lib/studio/questionnaire';
import { createClient } from '@/lib/supabase/client';

// What /expand and /generate accept: the form answers (+ the reviewed expansion for /generate).
export type GenerationRequest = FormAnswers & {
    authors: QuestionnaireInputs['authors'];
    expanded?: ExpandedFields;
};

// BYPASS NODE.JS - Connect DIRECTLY to Python service
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5002';

const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
    timeout: 600000, // 10 minutes for full paper generation
});

// Every call to the Python service carries the signed-in user's access token.
// getSession() refreshes an expired token before returning it.
apiClient.interceptors.request.use(async (config) => {
    const { data: { session } } = await createClient().auth.getSession();
    if (session) {
        config.headers.Authorization = `Bearer ${session.access_token}`;
    }
    return config;
});

export const paperApi = {
    /**
     * Turn the 3-step answers into the structured fields the paper prompts use,
     * for the user to review before generating. One LLM call.
     */
    expandInputs: async (inputs: GenerationRequest): Promise<ExpansionResult> => {
        const response = await apiClient.post('/expand', inputs);
        return response.data;
    },

    /**
     * Generate a complete research paper - DIRECT Python call
     */
    generatePaper: async (inputs: GenerationRequest): Promise<GenerationResponse> => {
        // Legacy JSON response until the workspace consumes the SSE stream.
        const response = await apiClient.post('/generate?stream=false', inputs);
        // Python returns { paper_sections: {...}, metadata: {...} }
        // Transform to match our frontend expectation
        return {
            success: true,
            data: {
                generated_text: response.data.paper_sections,
                metadata: response.data.metadata,
                paper_id: response.data.paper_id,
            }
        };
    },

    /**
     * Server-rendered LaTeX for a saved paper. The backend is the single source
     * of truth for formatting; the editor never builds LaTeX itself.
     */
    formatPaper: async (paperId: string, mode?: string): Promise<FormatResponse> => {
        const response = await apiClient.post(`/papers/${paperId}/format`, mode ? { mode } : {});
        return response.data;
    },

    /**
     * Run the originality check on the saved paper (verbatim fingerprints,
     * span alignment, paraphrase). The report is stored server-side too.
     */
    checkPlagiarism: async (paperId: string): Promise<PlagiarismReport> => {
        const response = await apiClient.post(`/papers/${paperId}/plagiarism`, {});
        return response.data;
    },

    /**
     * The newest stored originality report, or null if none was run yet.
     */
    latestPlagiarismReport: async (paperId: string): Promise<PlagiarismReport | null> => {
        try {
            const response = await apiClient.get(`/papers/${paperId}/plagiarism`);
            return response.data;
        } catch (err) {
            if (axios.isAxiosError(err) && err.response?.status === 404) return null;
            throw err;
        }
    },

    /**
     * Check API health - Python service
     */
    healthCheck: async (): Promise<{ status: string }> => {
        const response = await apiClient.get('/health');
        return response.data;
    },

    /**
     * Future: Refine paper with Model-2
     */
    refinePaper: async (content: string): Promise<{ refined: string }> => {
        const response = await apiClient.post('/api/v1/refine', { content });
        return response.data;
    },
};

export default apiClient;
