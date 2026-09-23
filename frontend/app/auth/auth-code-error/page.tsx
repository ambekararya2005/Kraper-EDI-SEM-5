// frontend/app/auth/auth-code-error/page.tsx

import Link from 'next/link';

export default async function AuthCodeErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;

  const message =
    reason === 'missing_code'
      ? 'That sign-in link is missing its code. It may have been opened twice, or truncated by an email client.'
      : reason
        ? decodeURIComponent(reason)
        : 'The sign-in link could not be verified. It may have expired.';

  return (
    <main className="min-h-[60vh] flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Sign-in didn&apos;t complete</h1>
        <p className="text-gray-400 text-sm leading-relaxed">{message}</p>
        <Link
          href="/login"
          className="inline-block px-6 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors"
        >
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
