import { createHmac, timingSafeEqual } from 'node:crypto'

const PAYSTACK_API = 'https://api.paystack.co'
const SIGNATURE_TOLERANCE_SECONDS = 300
const PAYMENTS_RELEASED = false

export type PaystackTransaction = {
  id: string | number
  reference: string
  status: string
  amount: string | number
  currency: string
  domain: string
  paid_at: string | null
}

type PaystackEnvelope<T> = { status: boolean; data: T }

export function isTestSecret(secret: string | undefined): secret is string {
  return Boolean(secret && /^sk_test_[A-Za-z0-9_-]{12,}$/.test(secret))
}

function isWebhookSecret(secret: string | undefined): secret is string {
  return Boolean(secret && secret.startsWith('whsec_') && secret.length >= 20)
}

export function isPaystackCheckoutEnabled(env: Record<string, string | undefined> = process.env) {
  const testSecret = isTestSecret(env.PAYSTACK_SECRET_KEY)
  const webhookSecret = isWebhookSecret(env.PAYSTACK_WEBHOOK_SECRET)
  const legacyWebhookAllowed = env.PAYSTACK_ALLOW_LEGACY_WEBHOOK_SIGNATURE === 'true'

  return PAYMENTS_RELEASED
    && env.PAYSTACK_NGN_PRICING_APPROVED === 'true'
    && testSecret
    && (webhookSecret || legacyWebhookAllowed)
}

export function toNgnKobo(amount: string | number, currency: string) {
  if (currency !== 'NGN') throw new Error('Paystack checkout requires an NGN-priced order.')
  const normalized = String(amount).trim()
  const match = normalized.match(/^(\d+)(?:\.(\d{1,2}))?$/)
  if (!match) throw new Error('Order total must have no more than two decimal places.')

  const whole = BigInt(match[1])
  const fraction = BigInt((match[2] ?? '').padEnd(2, '0') || '0')
  const kobo = whole * BigInt(100) + fraction
  if (kobo <= BigInt(0) || kobo > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Order total is outside the supported Paystack amount range.')
  }
  return kobo.toString()
}

export function parsePaystackJson<T>(text: string): T {
  const reviver = function (this: unknown, key: string, value: unknown, context?: { source?: string }) {
    if ((key === 'id' || key === 'amount') && typeof value === 'number' && context?.source && /^\d+$/.test(context.source)) {
      return context.source
    }
    return value
  }
  try {
    return JSON.parse(text, reviver as (this: unknown, key: string, value: unknown) => unknown) as T
  } catch {
    throw new Error('Paystack returned an invalid response.')
  }
}

function requireTestSecret() {
  const secret = process.env.PAYSTACK_SECRET_KEY
  if (!isTestSecret(secret)) throw new Error('Paystack test credentials are not configured.')
  return secret
}

export async function initializePaystackTransaction(input: {
  email: string
  amountKobo: string
  reference: string
  orderId: string
}, fetcher: typeof fetch = fetch) {
  if (!/^[1-9]\d{0,15}$/.test(input.amountKobo)
    || BigInt(input.amountKobo) > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Paystack amount must be a positive integer number of kobo within the supported range.')
  }
  const secret = requireTestSecret()
  const response = await fetcher(`${PAYSTACK_API}/transaction/initialize`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: 'NGN',
      reference: input.reference,
      metadata: { order_id: input.orderId },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
  const payload = parsePaystackJson<PaystackEnvelope<{ authorization_url: string; reference: string }>>(
    await response.text(),
  )
  if (!response.ok || !payload.status || payload.data.reference !== input.reference) {
    throw new Error('Paystack could not initialize this test transaction.')
  }
  const authorizationUrl = new URL(payload.data.authorization_url)
  if (authorizationUrl.protocol !== 'https:' || authorizationUrl.hostname !== 'checkout.paystack.com') {
    throw new Error('Paystack returned an unexpected checkout URL.')
  }
  return { authorizationUrl: authorizationUrl.toString(), reference: payload.data.reference }
}

export async function verifyPaystackTransaction(reference: string, fetcher: typeof fetch = fetch) {
  const secret = requireTestSecret()
  const response = await fetcher(`${PAYSTACK_API}/transaction/verify/${encodeURIComponent(reference)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${secret}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
  const payload = parsePaystackJson<PaystackEnvelope<PaystackTransaction>>(await response.text())
  if (!response.ok || !payload.status || !payload.data) {
    throw new Error('Paystack could not verify this test transaction.')
  }
  return payload.data
}

function safeHexEqual(expected: Buffer, candidateHex: string) {
  if (!/^[0-9a-f]{128}$/i.test(candidateHex)) return false
  const candidate = Buffer.from(candidateHex, 'hex')
  return candidate.length === expected.length && timingSafeEqual(expected, candidate)
}

export function verifyPaystackWebhookSignature(
  rawBody: Buffer,
  headers: { paystackSignature?: string | null; legacySignature?: string | null },
  env: Record<string, string | undefined> = process.env,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  if (headers.paystackSignature) {
    const secret = env.PAYSTACK_WEBHOOK_SECRET
    if (!isWebhookSecret(secret)) return false

    let timestamp: number | undefined
    const signatures: string[] = []
    for (const part of headers.paystackSignature.split(',')) {
      const separator = part.indexOf('=')
      if (separator < 0) continue
      const key = part.slice(0, separator).trim()
      const value = part.slice(separator + 1).trim()
      if (key === 't') {
        if (timestamp !== undefined || !/^\d+$/.test(value)) return false
        timestamp = Number(value)
      } else if (key === 'v1') {
        const colon = value.indexOf(':')
        if (colon > 0) signatures.push(value.slice(colon + 1))
      }
    }

    if (timestamp === undefined || !Number.isSafeInteger(timestamp)
      || Math.abs(nowSeconds - timestamp) > SIGNATURE_TOLERANCE_SECONDS) return false

    const expected = createHmac('sha512', secret).update(`${timestamp}.`).update(rawBody).digest()
    return signatures.some((signature) => safeHexEqual(expected, signature))
  }

  const legacySecret = env.PAYSTACK_SECRET_KEY
  if (env.PAYSTACK_ALLOW_LEGACY_WEBHOOK_SIGNATURE !== 'true'
    || !isTestSecret(legacySecret)
    || !headers.legacySignature) return false
  const expected = createHmac('sha512', legacySecret).update(rawBody).digest()
  return safeHexEqual(expected, headers.legacySignature)
}

export function normalizeTransactionId(id: string | number) {
  const normalized = String(id)
  if (!/^\d{1,20}$/.test(normalized)) throw new Error('Paystack returned an invalid transaction id.')
  return normalized
}

export function classifyPaystackTransaction(
  transaction: PaystackTransaction,
  expected: { reference: string; amountKobo: string; currency: string },
) {
  const amount = String(transaction.amount)
  if (transaction.domain !== 'test'
    || transaction.reference !== expected.reference
    || transaction.currency !== expected.currency
    || !/^\d+$/.test(amount)
    || !/^\d+$/.test(expected.amountKobo)
    || BigInt(amount) !== BigInt(expected.amountKobo)) {
    return 'mismatch' as const
  }
  if (transaction.status === 'success') return 'success' as const
  if (transaction.status === 'failed' || transaction.status === 'abandoned') return 'failed' as const
  if (transaction.status === 'reversed') return 'reversed' as const
  return 'pending' as const
}
