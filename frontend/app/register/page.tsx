'use client';

import { useActionState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { signUpWithPassword, signInWithGoogle, type AuthState } from '@/lib/auth/actions';

const inputClass =
    'w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-gray-600 focus:outline-none focus:border-white/30';

export default function RegisterPage() {
    const [state, action, pending] = useActionState<AuthState, FormData>(signUpWithPassword, null);

    return (
        <div className="min-h-screen bg-void flex items-center justify-center p-4 relative overflow-hidden">
            {/* Background Ambience */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-nebula-500/10 rounded-full blur-[120px] animate-pulse" />
                <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:40px_40px] opacity-20" />
            </div>

            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5 }}
                className="relative z-10 w-full max-w-md"
            >
                <div className="text-center mb-8">
                    <Link href="/" className="inline-flex items-center gap-2 mb-4 group">
                        <div className="w-10 h-10 rounded-xl bg-nebula-gradient flex items-center justify-center shadow-[0_0_20px_rgba(99,102,241,0.5)] group-hover:scale-110 transition-transform duration-300">
                            <span className="font-bold text-white text-xl">K</span>
                        </div>
                    </Link>
                    <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">Create Account</h1>
                    <p className="text-dust mt-2">Request access to the KRAPER research terminal.</p>
                </div>

                <Card className="border-white/10 bg-black/40 backdrop-blur-xl shadow-2xl">
                    <CardHeader>
                        <CardTitle>Register</CardTitle>
                        <CardDescription>Sign up with Google or email</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="w-full space-y-6">
                            <form action={signInWithGoogle}>
                                <input type="hidden" name="next" value="/dashboard" />
                                <button
                                    type="submit"
                                    className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-white transition-colors"
                                >
                                    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
                                        <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84z" />
                                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84c.87-2.6 3.3-4.51 6.16-4.51z" />
                                    </svg>
                                    Continue with Google
                                </button>
                            </form>

                            <div className="flex items-center gap-4">
                                <div className="h-px flex-1 bg-white/10" />
                                <span className="text-xs uppercase tracking-wider text-gray-500">or</span>
                                <div className="h-px flex-1 bg-white/10" />
                            </div>

                            <form action={action} className="space-y-4">
                                <div className="space-y-2">
                                    <label htmlFor="full_name" className="text-sm text-gray-300">Full name</label>
                                    <input id="full_name" name="full_name" type="text" autoComplete="name" className={inputClass} placeholder="Ada Lovelace" />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="email" className="text-sm text-gray-300">Email</label>
                                    <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} placeholder="you@vit.edu" />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="password" className="text-sm text-gray-300">Password</label>
                                    <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} className={inputClass} placeholder="At least 8 characters" />
                                </div>

                                {state?.error && (
                                    <p role="alert" className="text-sm text-red-400">{state.error}</p>
                                )}
                                {state?.message && (
                                    <p role="status" className="text-sm text-emerald-400">{state.message}</p>
                                )}

                                <button
                                    type="submit"
                                    disabled={pending}
                                    className="w-full px-4 py-3 rounded-xl bg-white text-black font-medium hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                >
                                    {pending ? 'Working…' : 'Create account'}
                                </button>
                            </form>

                            <p className="text-center text-sm text-gray-500">
                                Already have an account?{' '}
                                <Link href="/login" className="text-white hover:underline">Sign in</Link>
                            </p>
                        </div>
                    </CardContent>
                </Card>
            </motion.div>
        </div>
    );
}
