// frontend/app/auth/callback/route.ts
//
// Where Google OAuth and magic-link emails land. Supabase sends the browser
// here with a ?code=, which we trade for a session cookie.

import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/dashboard';

  // Supabase reports provider-side failures as query params, not as a missing code.
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');
  if (error) {
    return NextResponse.redirect(
      `${origin}/auth/auth-code-error?reason=${encodeURIComponent(errorDescription ?? error)}`
    );
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/auth/auth-code-error?reason=missing_code`);
  }

  const supabase = await createClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(
      `${origin}/auth/auth-code-error?reason=${encodeURIComponent(exchangeError.message)}`
    );
  }

  // Only allow relative redirects — an absolute `next` would be an open redirect.
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';

  // Behind Cloudflare the origin is the worker's internal host, so prefer the
  // forwarded host in production.
  const forwardedHost = request.headers.get('x-forwarded-host');
  const isLocal = process.env.NODE_ENV === 'development';

  if (isLocal || !forwardedHost) {
    return NextResponse.redirect(`${origin}${safeNext}`);
  }
  return NextResponse.redirect(`https://${forwardedHost}${safeNext}`);
}
