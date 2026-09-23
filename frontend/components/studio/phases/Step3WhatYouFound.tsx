'use client';

import { usePaperStore } from '@/lib/store/paperStore';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { isHypothetical } from '@/lib/studio/questionnaire';

export default function Step3WhatYouFound() {
    const { inputs, updateInput } = usePaperStore();
    const hypothetical = isHypothetical(inputs);

    return (
        <div className="space-y-8">
            {/* Q8: Results (expected outcomes when the work is hypothetical) */}
            <Card>
                <CardHeader>
                    {hypothetical ? (
                        <>
                            <CardTitle>What Outcomes Do You Expect? ⭐</CardTitle>
                            <CardDescription>
                                Describe the results you expect once the work is done and how you would measure them. Numbers are optional.
                            </CardDescription>
                        </>
                    ) : (
                        <>
                            <CardTitle>What Are Your Results? ⭐</CardTitle>
                            <CardDescription>
                                Give your actual measurements, with numbers, and the baselines&apos; numbers if you have them.
                            </CardDescription>
                        </>
                    )}
                </CardHeader>
                <CardContent>
                    <Textarea
                        placeholder={hypothetical
                            ? 'e.g., "Expected to reduce latency noticeably compared with the rule-based system, measured on a held-out test set."'
                            : "Example:\nAccuracy: 87.3% (baseline: 72.1%)\nProcessing time: 45ms (baseline: 120ms)"}
                        value={inputs.results || ''}
                        onChange={(e) => updateInput('results', e.target.value)}
                        rows={6}
                    />
                </CardContent>
            </Card>

            {/* Q9: Interpretation (meaning + comparison) */}
            <Card>
                <CardHeader>
                    <CardTitle>What Do the Results Mean? ⭐</CardTitle>
                    <CardDescription>
                        Why are the results good or significant, and how do they compare with the existing methods? Explain in 3-5 sentences.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Textarea
                        placeholder='e.g., "Our approach outperforms Method X because it handles Y better. Method Z is more accurate but 3x slower."'
                        value={inputs.interpretation || ''}
                        onChange={(e) => updateInput('interpretation', e.target.value)}
                        rows={5}
                    />
                </CardContent>
            </Card>

            {/* Q10: Limitations and future work */}
            <Card>
                <CardHeader>
                    <CardTitle>Limitations and Future Work ⭐</CardTitle>
                    <CardDescription>
                        What can&apos;t your approach do yet, and what are the next steps? Be honest about assumptions that limit it.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Textarea
                        placeholder={'Example:\n- Only works on English text\n- Not tested beyond 10,000 samples\n- Next: extend to multi-lingual support, test on larger datasets'}
                        value={inputs.limitations_and_future || ''}
                        onChange={(e) => updateInput('limitations_and_future', e.target.value)}
                        rows={6}
                    />
                </CardContent>
            </Card>

            {/* Advanced: all optional */}
            <details className="group space-y-8">
                <summary className="cursor-pointer select-none text-sm font-medium text-gray-400 hover:text-white transition-colors">
                    Advanced details (optional)
                </summary>

                <div className="space-y-8 mt-8">
                    {/* Formal Problem Definition */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Formal Problem Definition ➕</CardTitle>
                            <CardDescription>
                                Can you formally define the problem? (Input, Output, Constraints)
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Textarea
                                placeholder={"Input: What data is given?\nOutput: What should be produced?\nConstraints: What limitations?"}
                                value={inputs.formal_problem_def || ''}
                                onChange={(e) => updateInput('formal_problem_def', e.target.value)}
                                rows={5}
                            />
                        </CardContent>
                    </Card>

                    {/* Ethical Considerations */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Ethical Considerations ➕</CardTitle>
                            <CardDescription>
                                Are there ethical implications or bias concerns? (Privacy issues, potential biases, misuse concerns)
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Textarea
                                value={inputs.ethical_considerations || ''}
                                onChange={(e) => updateInput('ethical_considerations', e.target.value)}
                                rows={4}
                            />
                        </CardContent>
                    </Card>

                    {/* Special Requirements */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Special Requirements ➕</CardTitle>
                            <CardDescription>
                                Any other specific needs for the paper?
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Textarea
                                placeholder='e.g., "Must emphasize real-time capabilities", "Focus on practical applications"'
                                value={inputs.special_requirements || ''}
                                onChange={(e) => updateInput('special_requirements', e.target.value)}
                                rows={3}
                            />
                        </CardContent>
                    </Card>
                </div>
            </details>
        </div>
    );
}
