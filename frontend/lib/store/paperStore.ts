import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { QuestionnaireInputs, GeneratedPaper, FormattingMode, CachedExpansion } from '@/lib/types';
import { migrateLegacyInputs } from '@/lib/studio/questionnaire';

interface PaperStore {
    // Questionnaire State
    inputs: Partial<QuestionnaireInputs>;
    currentStep: number;
    totalSteps: number;

    // Expansion of the answers (reviewed by the user), cached for regeneration
    expansion: CachedExpansion | null;
    // Row in public.questionnaires that mirrors this draft
    questionnaireId: string | null;

    // Generated Content
    generatedSections: Partial<GeneratedPaper>;
    // public.papers row for the generated paper (formatting is done server-side)
    paperId: string | null;
    formattingMode: FormattingMode;

    // UI State
    isGenerating: boolean;
    error: string | null;

    // Actions
    updateInput: (field: keyof QuestionnaireInputs, value: any) => void;
    updateInputs: (inputs: Partial<QuestionnaireInputs>) => void;
    setCurrentStep: (step: number) => void;
    nextStep: () => void;
    previousStep: () => void;
    setExpansion: (expansion: CachedExpansion | null) => void;
    setQuestionnaireId: (id: string | null) => void;
    setGeneratedSections: (sections: Partial<GeneratedPaper>) => void;
    setPaperId: (id: string | null) => void;
    setFormattingMode: (mode: FormattingMode) => void;
    setIsGenerating: (isGenerating: boolean) => void;
    setError: (error: string | null) => void;
    reset: () => void;
}

const initialState = {
    inputs: {
        // Author Info
        authors: [
            { name: '', email: '', department: '', institution: '' }
        ],

        domain: '',
        research_topic: '',
    },
    currentStep: 0,
    totalSteps: 3, // Your work / How you did it / What you found
    expansion: null,
    questionnaireId: null,
    generatedSections: {},
    paperId: null,
    formattingMode: 'IEEE' as FormattingMode,
    isGenerating: false,
    error: null,
};

export const usePaperStore = create<PaperStore>()(
    persist(
        (set, get) => ({
            ...initialState,

            updateInput: (field, value) =>
                set((state) => ({
                    inputs: { ...state.inputs, [field]: value },
                })),

            updateInputs: (inputs) =>
                set((state) => ({
                    inputs: { ...state.inputs, ...inputs },
                })),

            setCurrentStep: (step) => set({ currentStep: step }),

            nextStep: () =>
                set((state) => ({
                    currentStep: Math.min(state.currentStep + 1, state.totalSteps - 1),
                })),

            previousStep: () =>
                set((state) => ({
                    currentStep: Math.max(state.currentStep - 1, 0),
                })),

            setExpansion: (expansion) => set({ expansion }),

            setQuestionnaireId: (questionnaireId) => set({ questionnaireId }),

            setGeneratedSections: (sections) =>
                set({ generatedSections: sections }),

            setPaperId: (paperId) => set({ paperId }),

            setFormattingMode: (mode) => set({ formattingMode: mode }),

            setIsGenerating: (isGenerating) => set({ isGenerating }),

            setError: (error) => set({ error }),

            reset: () => set(initialState),
        }),
        {
            name: 'kraper-paper-storage',
            // v2: 8-phase form -> 3 steps. Old drafts are converted, and the step
            // index reset (an old step 5 would point past the new last step).
            version: 2,
            migrate: (persisted, version) => {
                const state = (persisted ?? {}) as { inputs?: Parameters<typeof migrateLegacyInputs>[0] };
                if (version < 2) {
                    return {
                        ...state,
                        inputs: migrateLegacyInputs(state.inputs ?? {}),
                        currentStep: 0,
                        expansion: null,
                        questionnaireId: null,
                    } as unknown as PaperStore;
                }
                return persisted as PaperStore;
            },
            partialize: (state) => ({
                inputs: state.inputs,
                currentStep: state.currentStep,
                formattingMode: state.formattingMode,
                expansion: state.expansion,
                questionnaireId: state.questionnaireId,
            }),
        }
    )
);
