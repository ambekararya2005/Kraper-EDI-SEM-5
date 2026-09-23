// frontend/lib/supabase/server.ts
// Server-side Supabase client for Server Components, Server Actions and Route
// Handlers. cookies() is async in Next 15+, so this factory is async too —
// every call site must await it.

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@/lib/database.types';

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Components cannot set cookies. This throw is expected and
            // safe to swallow: proxy.ts has already refreshed the session.
          }
        },
      },
    }
  );
}

/**
 * The authenticated user, or null.
 *
 * Always uses getUser(), never getSession(). getSession() reads the cookie
 * without contacting the auth server, so its payload is client-spoofable and
 * must not be trusted on the server.
 */
export async function getUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** The current user's profile row, or null if signed out. */
export async function getProfile() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  return data;
}
