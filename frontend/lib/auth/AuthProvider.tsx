// frontend/lib/auth/AuthProvider.tsx
//
// Client-side session context, for components that need the user reactively
// (the Navbar avatar, for instance). The server is still the authority — this
// is convenience, never authorization. Route protection lives in proxy.ts.
//
// Seed it from the server in app/layout.tsx so the first paint is already
// correct and the avatar doesn't flicker:
//
//   const user = await getUser();
//   <AuthProvider initialUser={user}> ... </AuthProvider>

'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextValue>({ user: null, loading: true });

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({
  children,
  initialUser = null,
}: {
  children: ReactNode;
  initialUser?: User | null;
}) {
  const [user, setUser] = useState<User | null>(initialUser);
  const [loading, setLoading] = useState(!initialUser);

  // One client for the component's lifetime, not one per render.
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    let active = true;

    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setUser(data.user ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const value = useMemo(() => ({ user, loading }), [user, loading]);

  // Render children immediately. The old Firebase provider blocked the whole
  // tree until auth resolved, which cost a visible blank frame on every load.
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
