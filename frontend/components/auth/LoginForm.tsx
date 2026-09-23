// frontend/components/auth/LoginForm.tsx
//
// All three sign-in methods in one client component. Drop it into your existing
// login page and restyle to match — the logic is what matters here.
//
// Uses React 19's useActionState (NOT useFormState from react-dom, which is
// the React 18 spelling and is deprecated).

'use client';

import { useActionState, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  signInWithPassword,
  signInWithMagicLink,
  signInWithGoogle,
  type AuthState,
} from '@/lib/auth/actions';

type Mode = 'password' | 'magic';

export default function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get('next') ?? '/dashboard';
  const [mode, setMode] = useState<Mode>('password');

  const [pwState, pwAction, pwPending] = useActionState<AuthState, FormData>(
    signInWithPassword,
    null
  );
  const [magicState, magicAction, magicPending] = useActionState<AuthState, FormData>(
    signInWithMagicLink,
    null
  );

  const state = mode === 'password' ? pwState : magicState;
  const pending = mode === 'password' ? pwPending : magicPending;

  return (
    <div className="w-full max-w-md space-y-6">
      {/* Google — a plain form posting to a server action, so it works without JS */}
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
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

      {/* Email — password or magic link */}
      <form action={mode === 'password' ? pwAction : magicAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />

        <div className="space-y-2">
          <label htmlFor="email" className="text-sm text-gray-300">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-gray-600 focus:outline-none focus:border-white/30"
            placeholder="you@vit.edu"
          />
        </div>

        {mode === 'password' && (
          <div className="space-y-2">
            <label htmlFor="password" className="text-sm text-gray-300">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-gray-600 focus:outline-none focus:border-white/30"
              placeholder="••••••••"
            />
          </div>
        )}

        {state?.error && (
          <p role="alert" className="text-sm text-red-400">
            {state.error}
          </p>
        )}
        {state?.message && (
          <p role="status" className="text-sm text-emerald-400">
            {state.message}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full px-4 py-3 rounded-xl bg-white text-black font-medium hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {pending
            ? 'Working…'
            : mode === 'password'
              ? 'Sign in'
              : 'Send sign-in link'}
        </button>
      </form>

      <button
        type="button"
        onClick={() => setMode(mode === 'password' ? 'magic' : 'password')}
        className="w-full text-sm text-gray-400 hover:text-white transition-colors"
      >
        {mode === 'password'
          ? 'Email me a sign-in link instead'
          : 'Use a password instead'}
      </button>

      <p className="text-center text-sm text-gray-500">
        No account?{' '}
        <Link href="/register" className="text-white hover:underline">
          Create one
        </Link>
      </p>
    </div>
  );
}
