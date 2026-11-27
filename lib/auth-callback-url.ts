export function authCallbackUrl(env: Record<string, string | undefined> = process.env) {
  if (env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL) {
    return env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL
  }

  const host = env.VERCEL_ENV === 'production'
    ? env.VERCEL_PROJECT_PRODUCTION_URL ?? env.VERCEL_URL
    : env.VERCEL_URL

  return host ? `https://${host}/auth/callback` : 'http://localhost:3000/auth/callback'
}
