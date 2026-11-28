import { chmodSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertLocalSupabaseUrl } from './local-supabase-env.mjs'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const result = spawnSync('supabase', ['status', '--output', 'env'], {
  cwd: projectRoot,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
})

if (result.error) throw new Error(`Could not run Supabase CLI: ${result.error.message}`)
if (result.status !== 0) throw new Error('Supabase local stack is not running. Start it with `supabase start` and retry.')

const cliValues = {}
for (const line of result.stdout.split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
  if (!match) continue
  const [, key, rawValue] = match
  try {
    cliValues[key] = JSON.parse(rawValue)
  } catch {
    cliValues[key] = rawValue
  }
}

const apiUrl = cliValues.API_URL
assertLocalSupabaseUrl(apiUrl)
if (!cliValues.ANON_KEY || !cliValues.SERVICE_ROLE_KEY) {
  throw new Error('Supabase CLI did not return local anon and service-role keys; no environment file was written.')
}

const content = [
  `NEXT_PUBLIC_SUPABASE_URL=${JSON.stringify(apiUrl)}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${JSON.stringify(cliValues.ANON_KEY)}`,
  `LOCAL_SUPABASE_SERVICE_ROLE_KEY=${JSON.stringify(cliValues.SERVICE_ROLE_KEY)}`,
  '',
].join('\n')
const target = path.join(projectRoot, '.env.local.supabase')
writeFileSync(target, content, { mode: 0o600 })
chmodSync(target, 0o600)
console.log('Wrote .env.local.supabase with loopback-only Supabase values. Existing .env files were not changed.')
