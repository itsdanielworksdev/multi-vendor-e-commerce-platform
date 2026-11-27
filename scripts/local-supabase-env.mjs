import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envFile = path.join(projectRoot, '.env.local.supabase')

export function assertLocalSupabaseUrl(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error('Local Supabase URL is missing or invalid. Run `pnpm supabase:local:env` after `supabase start`.')
  }

  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error(`Refusing non-local Supabase URL: ${url.origin}`)
  }

  return url
}

export function readLocalSupabaseEnv() {
  let contents
  try {
    contents = readFileSync(envFile, 'utf8')
  } catch {
    throw new Error('Missing .env.local.supabase. Start the local stack, then run `pnpm supabase:local:env`.')
  }

  const values = {}
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (!match) continue
    const [, key, rawValue] = match
    try {
      values[key] = JSON.parse(rawValue)
    } catch {
      values[key] = rawValue
    }
  }

  assertLocalSupabaseUrl(values.NEXT_PUBLIC_SUPABASE_URL)
  for (const name of ['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'LOCAL_SUPABASE_SERVICE_ROLE_KEY']) {
    if (!values[name]) throw new Error(`Missing ${name} in .env.local.supabase.`)
  }

  return values
}

export function localEnvironment() {
  const values = readLocalSupabaseEnv()
  return {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: values.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: values.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: values.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL: 'http://localhost:3000/auth/callback',
  }
}

export const localProjectRoot = projectRoot
