'use client';

import { usePaperStore } from '@/lib/store/paperStore';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { APPROACH_TEMPLATE } from '@/lib/studio/questionnaire';

export default function Step2HowYouDidIt() {
    const { inputs, updateInput } = usePaperStore();

    return (
        <div className="space-y-8">
            {/* Q5: Approach (overview + workflow + algorithms) */}
            <Card>
                <CardHeader>
                    <CardTitle>Your Approach ⭐</CardTitle>
                    <CardDescription>
                        Fill in the three parts: your main idea, the steps from input to output, and the algorithms or techniques you use and why you chose them.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Textarea
                        placeholder={APPROACH_TEMPLATE}
                        value={inputs.approach || ''}
                        onFocus={() => {
                            if (!inputs.approach) updateInput('approach', APPROACH_TEMPLATE);
                        }}
                        onChange={(e) => updateInput('approach', e.target.value)}
                        rows={12}
                    />
                </CardContent>
            </Card>

            {/* Q6: Data and tools */}
            <Card>
                <CardHeader>
                    <CardTitle>Data and Tools ⭐</CardTitle>
                    <CardDescription>
                        What data does your research use (name, size, source, or how it would be collected)? What languages, frameworks and platforms did you use?
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Textarea
                        placeholder="e.g., 50,000 labelled tweets from the X API, 80/20 split. Python with TensorFlow, trained on Google Colab."
                        value={inputs.data_and_tools || ''}
                        onChange={(e) => updateInput('data_and_tools', e.target.value)}
                        rows={5}
                    />
                </CardContent>
            </Card>

            {/* Q7: Baselines and related work */}
            <Card>
                <CardHeader>
                    <CardTitle>Baselines and Related Work ⭐</CardTitle>
                    <CardDescription>
                        Which existing methods do you compare against? What other approaches exist, and what are their main limitations?
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Textarea
                        placeholder={'e.g., "Compared against BERT-base and an SVM classifier. Rule-based matching is fast but cannot handle complex patterns."'}
                        value={inputs.baselines || ''}
                        onChange={(e) => updateInput('baselines', e.target.value)}
                        rows={5}
                    />
                </CardContent>
            </Card>
        </div>
    );
}
