import 'server-only'

import { createHmac } from 'node:crypto'
import { headers } from 'next/headers'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'

const budgets = {
  login: { account: { limit: 8, window: '15 m' }, ip: { limit: 50, window: '15 m' } },
  signUp: { account: { limit: 3, window: '1 h' }, ip: { limit: 10, window: '1 h' } },
  recovery: { account: { limit: 3, window: '1 h' }, ip: { limit: 10, window: '1 h' } },
} as const

type AuthFlow = keyof typeof budgets
type GateResult = 'allowed' | 'limited' | 'unavailable'

let redisClient: Redis | undefined
const limiters = new Map<string, Ratelimit>()

function isLocalSupabaseTestMode() {
  if (process.env.LOCAL_SUPABASE_TEST_MODE !== '1' || process.env.NODE_ENV === 'production') return false
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  } catch {
    return false
  }
}

function getRedis() {
  if (redisClient) return redisClient
  const url = process.env.KV_REST_API_URL
  const token = process.env.KV_REST_API_TOKEN
  if (!url || !token) throw new Error('Upstash REST credentials are unavailable.')
  redisClient = new Redis({ url, token })
  return redisClient
}

function fingerprint(value: string, secret: string) {
  return createHmac('sha256', secret).update(value).digest('hex')
}

function getLimiter(flow: AuthFlow, dimension: 'account' | 'ip') {
  const key = `${flow}:${dimension}`
  const existing = limiters.get(key)
  if (existing) return existing

  const budget = budgets[flow][dimension]
  const limiter = new Ratelimit({
    redis: getRedis(),
    limiter: Ratelimit.slidingWindow(budget.limit, budget.window),
    prefix: `marketplace:auth:${key}`,
    analytics: false,
    timeout: 2500,
  })
  limiters.set(key, limiter)
  return limiter
}

export async function checkAuthRateLimit(flow: AuthFlow, email: string): Promise<GateResult> {
  if (isLocalSupabaseTestMode()) return 'allowed'

  try {
    const token = process.env.KV_REST_API_TOKEN
    if (!token) throw new Error('Upstash REST token is unavailable.')
    const requestHeaders = await headers()
    const forwardedFor = requestHeaders.get('x-vercel-forwarded-for')
      ?? requestHeaders.get('x-real-ip')
      ?? requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim()
      ?? 'unknown-client'
    const accountId = fingerprint(`account:${email.trim().toLowerCase()}`, token)
    const ipId = fingerprint(`ip:${forwardedFor}`, token)
    const results = await Promise.all([
      getLimiter(flow, 'account').limit(accountId),
      getLimiter(flow, 'ip').limit(ipId),
    ])
    await Promise.all(results.map((result) => result.pending))

    if (results.some((result) => result.reason === 'timeout')) return 'unavailable'
    return results.every((result) => result.success) ? 'allowed' : 'limited'
  } catch {
    return 'unavailable'
  }
}
