// Mirrors the questionnaire draft into public.questionnaires and caches the
// reviewed expansion under answers.expanded, so regenerating (or opening the
// draft on another device) doesn't pay for the expansion LLM call again.
// Best effort: failures are logged and generation carries on without the cache.

import { createClient } from '@/lib/supabase/client';
import type { Json } from '@/lib/database.types';
import type { CachedExpansion, QuestionnaireInputs } from '@/lib/types';
import { formAnswers } from '@/lib/studio/questionnaire';

type Inputs = Partial<QuestionnaireInputs>;

/** The cached expansion on this questionnaire row, if it was derived from answers with this hash. */
export async function loadCachedExpansion(questionnaireId: string, sourceHash: string): Promise<CachedExpansion | null> {
    const supabase = createClient();
    const { data, error } = await supabase
        .from('questionnaires')
        .select('answers')
        .eq('id', questionnaireId)
        .maybeSingle();
    if (error) {
        console.warn('Could not read cached expansion:', error.message);
        return null;
    }
    const expanded = (data?.answers as { expanded?: CachedExpansion } | null)?.expanded;
    return expanded && expanded.sourceHash === sourceHash ? expanded : null;
}

/** Insert or update the draft row with the current answers and expansion. Returns the row id. */
export async function saveQuestionnaire(
    questionnaireId: string | null,
    inputs: Inputs,
    expansion: CachedExpansion | null,
): Promise<string | null> {
    const supabase = createClient();
    const answers = { ...formAnswers(inputs), ...(expansion ? { expanded: expansion } : {}) } as unknown as Json;
    const row = {
        title: inputs.research_topic || null,
        domain: inputs.domain || null,
        research_topic: inputs.research_topic || null,
        answers,
        authors: (inputs.authors ?? []) as unknown as Json,
        current_phase: 3,
        total_phases: 3,
        is_complete: true,
    };

    if (questionnaireId) {
        const { data, error } = await supabase
            .from('questionnaires')
            .update(row)
            .eq('id', questionnaireId)
            .select('id')
            .maybeSingle();
        if (!error && data) return data.id;
        if (error) console.warn('Could not update questionnaire:', error.message);
        // Row gone (deleted, or another account): fall through and create a new one.
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data, error } = await supabase
        .from('questionnaires')
        .insert({ ...row, user_id: user.id })
        .select('id')
        .single();
    if (error) {
        console.warn('Could not save questionnaire:', error.message);
        return null;
    }
    return data.id;
}
