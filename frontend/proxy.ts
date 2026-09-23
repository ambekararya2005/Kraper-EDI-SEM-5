// frontend/proxy.ts  —  NOTE THE FILENAME
//
// Next.js 16 renamed middleware.ts to proxy.ts and the exported function from
// `middleware` to `proxy`. On Next 15 or earlier this file must instead be
// named middleware.ts and export `middleware`. Your package.json pins
// next@16.x, so proxy.ts is correct here.
//
// This runs on every matched request and does two jobs:
//   1. refreshes the Supabase session cookie (tokens expire in an hour)
//   2. redirects signed-out users away from protected routes
//
// Do not add logic between createServerClient() and getUser(). A stray await
// there is the usual cause of users being randomly signed out.

import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// Routes that require a signed-in user. Everything else is public.
const PROTECTED_PREFIXES = ['/dashboard', '/studio', '/profile', '/recommendations'];

// Routes a signed-in user should be bounced away from.
const AUTH_ONLY_PREFIXES = ['/login', '/register'];

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
          if (headers) {
            Object.entries(headers).forEach(([key, value]) =>
              supabaseResponse.headers.set(key, value as string)
            );
          }
        },
      },
    }
  );

  // IMPORTANT: getUser(), not getSession(). This call is what refreshes the token.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  const isAuthOnly = AUTH_ONLY_PREFIXES.some((p) => pathname.startsWith(p));

  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    // So the login page can send them back where they were headed.
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  if (user && isAuthOnly) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    url.search = '';
    return NextResponse.redirect(url);
  }

  // Must return supabaseResponse as-is so the refreshed cookies survive.
  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Everything except static assets and image files. /auth/callback is
     * deliberately included — it needs the cookie plumbing to set the session.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
