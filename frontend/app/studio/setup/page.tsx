'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePaperStore } from '@/lib/store/paperStore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { missingForStep } from '@/lib/studio/questionnaire';

// Import step components
import Step1YourWork from '@/components/studio/phases/Step1YourWork';
import Step2HowYouDidIt from '@/components/studio/phases/Step2HowYouDidIt';
import Step3WhatYouFound from '@/components/studio/phases/Step3WhatYouFound';

const phases = [
    { component: Step1YourWork, title: 'Your Work' },
    { component: Step2HowYouDidIt, title: 'How You Did It' },
    { component: Step3WhatYouFound, title: 'What You Found' },
];

export default function QuestionnaireSetup() {
    const router = useRouter();
    const { inputs, currentStep, nextStep, previousStep } = usePaperStore();
    const [direction, setDirection] = useState(1);
    const [attempted, setAttempted] = useState(false);

    // Guard against a stale persisted index.
    const step = Math.min(currentStep, phases.length - 1);
    const CurrentPhaseComponent = phases[step].component;
    const progress = ((step + 1) / phases.length) * 100;
    const missing = missingForStep(step, inputs);

    const handleNext = () => {
        if (missing.length > 0) {
            setAttempted(true);
            return;
        }
        setAttempted(false);
        setDirection(1);
        if (step === phases.length - 1) {
            router.push('/studio/workspace');
        } else {
            nextStep();
        }
    };

    const handlePrevious = () => {
        setAttempted(false);
        setDirection(-1);
        previousStep();
    };

    return (
        <div className="min-h-screen bg-void text-starlight selection:bg-nebula-500/30 overflow-hidden relative">
            {/* Ambient Background */}
            <div className="fixed inset-0 z-0 pointer-events-none">
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-nebula-500/5 rounded-full blur-[120px] animate-orb-float" />
                <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.01)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.01)_1px,transparent_1px)] bg-[size:40px_40px] opacity-10" />
            </div>

            {/* Progress Bar */}
            <div className="fixed top-0 left-0 right-0 h-1 bg-white/5 z-50">
                <motion.div
                    className="h-full bg-nebula-gradient shadow-[0_0_15px_rgba(99,102,241,0.5)]"
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.5, ease: "circOut" }}
                />
            </div>

            {/* Header */}
            <header className="border-b border-white/5 bg-black/20 backdrop-blur-md sticky top-1 z-40">
                <div className="max-w-4xl mx-auto px-6 py-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-xs font-medium text-nebula-400 uppercase tracking-wider mb-1">
                                Step {step + 1} / {phases.length}
                            </h2>
                            <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
                                {phases[step].title}
                            </h1>
                        </div>
                        <div className="hidden sm:flex items-center gap-2 text-xs text-dust/50 border border-white/5 px-3 py-1 rounded-full">
                            <Sparkles className="w-3 h-3 text-yellow-500" />
                            <span>Draft saved on this device</span>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="relative z-10 max-w-4xl mx-auto px-6 py-12">
                <AnimatePresence mode="wait" custom={direction}>
                    <motion.div
                        key={step}
                        custom={direction}
                        initial={{ opacity: 0, x: direction * 50, filter: "blur(10px)" }}
                        animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                        exit={{ opacity: 0, x: direction * -50, filter: "blur(10px)" }}
                        transition={{ duration: 0.4, ease: "circOut" }}
                        className="min-h-[400px]"
                    >
                        <CurrentPhaseComponent />
                    </motion.div>
                </AnimatePresence>

                {/* Required answers still missing on this step */}
                {attempted && missing.length > 0 && (
                    <div role="alert" className="mt-8 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                        Please complete: {missing.join(' · ')}
                    </div>
                )}

                {/* Navigation */}
                <div className="flex items-center justify-between mt-12 pt-8 border-t border-white/5">
                    <Button
                        variant="ghost"
                        onClick={handlePrevious}
                        disabled={step === 0}
                        className="text-dust hover:text-white hover:bg-white/5"
                    >
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        Previous Step
                    </Button>

                    <Button onClick={handleNext} variant={step === phases.length - 1 ? "primary" : "outline"} className="px-8">
                        {step === phases.length - 1 ? (
                            <>
                                <Check className="w-4 h-4 mr-2" />
                                Initialize Generation
                            </>
                        ) : (
                            <>
                                Next Step
                                <ArrowRight className="w-4 h-4 ml-2" />
                            </>
                        )}
                    </Button>
                </div>
            </main>
        </div>
    );
}
