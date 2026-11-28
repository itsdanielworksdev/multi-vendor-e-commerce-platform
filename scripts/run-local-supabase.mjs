import { spawn } from 'node:child_process'
import { localEnvironment, localProjectRoot, readLocalSupabaseEnv } from './local-supabase-env.mjs'

const action = process.argv[2]
const commands = {
  dev: ['pnpm', ['run', 'dev']],
  test: ['pnpm', ['exec', 'vitest', 'run', 'tests/local-supabase/security.test.ts']],
  seed: ['node', ['scripts/seed-local-supabase.mjs']],
}

if (!commands[action]) throw new Error('Usage: node scripts/run-local-supabase.mjs <dev|test|seed>')
const [command, args] = commands[action]
const env = localEnvironment()
if (action === 'test') {
  env.LOCAL_SUPABASE_SERVICE_ROLE_KEY = readLocalSupabaseEnv().LOCAL_SUPABASE_SERVICE_ROLE_KEY
}

const child = spawn(command, args, {
  cwd: localProjectRoot,
  env,
  stdio: 'inherit',
})
child.on('error', (error) => {
  console.error(error)
  process.exitCode = 1
})
child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0)
})
