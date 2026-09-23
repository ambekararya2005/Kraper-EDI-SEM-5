'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';

export default function AuthCallbackPage() {
    const router = useRouter();
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const oauthError = params.get('error_description') || params.get('error');
        if (oauthError) {
            setError(oauthError);
            return;
        }

        // getSession() waits for the client to finish exchanging ?code= for a session.
        supabase.auth.getSession().then(({ data, error }) => {
            if (error || !data.session) {
                setError(error?.message ?? 'Sign-in could not be completed.');
                return;
            }
            router.replace('/dashboard');
        });
    }, [router]);

    return (
        <div className="min-h-screen bg-void flex items-center justify-center p-4">
            {error ? (
                <div className="max-w-md text-center space-y-4">
                    <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                        {error}
                    </div>
                    <a href="/login" className="text-white hover:text-nebula-400 hover:underline text-sm">
                        Back to sign in
                    </a>
                </div>
            ) : (
                <div className="flex items-center gap-3 text-dust">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Signing you in...
                </div>
            )}
        </div>
    );
}
