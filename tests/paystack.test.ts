import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHmac } from 'node:crypto'
import {
  classifyPaystackTransaction,
  initializePaystackTransaction,
  isPaystackCheckoutEnabled,
  isTestSecret,
  parsePaystackJson,
  verifyPaystackTransaction,
  toNgnKobo,
  verifyPaystackWebhookSignature,
  type PaystackTransaction,
} from '../lib/payments/paystack'

afterEach(() => vi.unstubAllEnvs())

const testSecret = 'sk_test_0123456789abcdefghijkl'
const webhookSecret = 'whsec_test_0123456789abcdefghijkl'

function transaction(overrides: Partial<PaystackTransaction> = {}): PaystackTransaction {
  return {
    id: '9007199254740993',
    reference: 'mp_testreference',
    status: 'success',
    amount: '12345',
    currency: 'NGN',
    domain: 'test',
    paid_at: '2026-11-27T12:00:00.000Z',
    ...overrides,
  }
}

describe('Paystack safety gates and amounts', () => {
  it('requires test credentials and NGN approval but remains hard-disabled before launch review', () => {
    expect(isTestSecret(testSecret)).toBe(true)
    expect(isTestSecret('sk_live_0123456789abcdefghijkl')).toBe(false)
    expect(isPaystackCheckoutEnabled({
      PAYSTACK_SECRET_KEY: testSecret,
      PAYSTACK_WEBHOOK_SECRET: webhookSecret,
      PAYSTACK_NGN_PRICING_APPROVED: 'false',
    })).toBe(false)
    expect(isPaystackCheckoutEnabled({
      PAYSTACK_SECRET_KEY: testSecret,
      PAYSTACK_WEBHOOK_SECRET: webhookSecret,
      PAYSTACK_NGN_PRICING_APPROVED: 'true',
    })).toBe(false)
    expect(isPaystackCheckoutEnabled({
      PAYSTACK_SECRET_KEY: 'sk_live_0123456789abcdefghijkl',
      PAYSTACK_WEBHOOK_SECRET: webhookSecret,
      PAYSTACK_NGN_PRICING_APPROVED: 'true',
    })).toBe(false)
  })

  it('converts only exact NGN decimal amounts into integer kobo', () => {
    expect(toNgnKobo('123.45', 'NGN')).toBe('12345')
    expect(toNgnKobo('0.5', 'NGN')).toBe('50')
    expect(toNgnKobo('12', 'NGN')).toBe('1200')
    expect(() => toNgnKobo('12.345', 'NGN')).toThrow()
    expect(() => toNgnKobo('12.00', 'USD')).toThrow()
    expect(() => toNgnKobo('0', 'NGN')).toThrow()
    expect(() => toNgnKobo('99999999999999999.99', 'NGN')).toThrow()
  })

  it('preserves large provider integer values without JavaScript number rounding', () => {
    const parsed = parsePaystackJson<{ data: { id: string; amount: string } }>(
      '{"data":{"id":9007199254740993,"amount":9007199254740993}}',
    )
    expect(parsed.data).toEqual({ id: '9007199254740993', amount: '9007199254740993' })
  })
})

describe('Paystack transaction boundaries', () => {
  it('sends only the server-calculated NGN amount and validates the provider checkout URL', async () => {
    vi.stubEnv('PAYSTACK_SECRET_KEY', testSecret)
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      status: true,
      data: { authorization_url: 'https://checkout.paystack.com/test-token', reference: 'mp_testreference' },
    }), { status: 200 }))

    const result = await initializePaystackTransaction({
      email: 'customer@marketplace.test',
      amountKobo: '12345',
      reference: 'mp_testreference',
      orderId: 'order-test-id',
    }, fetcher)

    expect(result.authorizationUrl).toBe('https://checkout.paystack.com/test-token')
    expect(fetcher).toHaveBeenCalledOnce()
    const [, request] = fetcher.mock.calls[0]
    expect(new Headers(request?.headers).get('authorization')).toBe(`Bearer ${testSecret}`)
    expect(JSON.parse(String(request?.body))).toMatchObject({ amount: '12345', currency: 'NGN', reference: 'mp_testreference' })
  })

  it('rejects non-integer or unsafe kobo amounts before contacting Paystack', async () => {
    vi.stubEnv('PAYSTACK_SECRET_KEY', testSecret)
    const fetcher = vi.fn<typeof fetch>()

    for (const amountKobo of ['0', '12.5', '0012', '-1', '9007199254740992']) {
      await expect(initializePaystackTransaction({
        email: 'customer@marketplace.test',
        amountKobo,
        reference: 'mp_testreference',
        orderId: 'order-test-id',
      }, fetcher)).rejects.toThrow('positive integer number of kobo')
    }
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('rejects a provider URL outside the trusted Paystack checkout host', async () => {
    vi.stubEnv('PAYSTACK_SECRET_KEY', testSecret)
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      status: true,
      data: { authorization_url: 'https://checkout.attacker.test/pay', reference: 'mp_testreference' },
    }), { status: 200 }))

    await expect(initializePaystackTransaction({
      email: 'customer@marketplace.test',
      amountKobo: '12345',
      reference: 'mp_testreference',
      orderId: 'order-test-id',
    }, fetcher)).rejects.toThrow('unexpected checkout URL')
  })

  it('verifies transaction status server-side and rejects unsuccessful API responses', async () => {
    vi.stubEnv('PAYSTACK_SECRET_KEY', testSecret)
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      status: true,
      data: transaction(),
    }), { status: 200 }))

    const verified = await verifyPaystackTransaction('mp_testreference', fetcher)
    expect(verified).toMatchObject({ id: '9007199254740993', status: 'success', domain: 'test' })
    expect(fetcher.mock.calls[0][0]).toBe('https://api.paystack.co/transaction/verify/mp_testreference')

    const failedFetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ status: false, data: null }), { status: 200 }))
    await expect(verifyPaystackTransaction('mp_testreference', failedFetcher)).rejects.toThrow('could not verify')
  })

  it('classifies only a verified test-domain transaction with the exact reference, amount, and currency as payable', () => {
    const expected = { reference: 'mp_testreference', amountKobo: '12345', currency: 'NGN' }
    expect(classifyPaystackTransaction(transaction({ reference: expected.reference }), expected)).toBe('success')
    expect(classifyPaystackTransaction(transaction({ status: 'failed', reference: expected.reference }), expected)).toBe('failed')
    expect(classifyPaystackTransaction(transaction({ status: 'reversed', reference: expected.reference }), expected)).toBe('reversed')
    expect(classifyPaystackTransaction(transaction({ reference: 'other-reference' }), expected)).toBe('mismatch')
    expect(classifyPaystackTransaction(transaction({ amount: '12344', reference: expected.reference }), expected)).toBe('mismatch')
    expect(classifyPaystackTransaction(transaction({ currency: 'USD', reference: expected.reference }), expected)).toBe('mismatch')
    expect(classifyPaystackTransaction(transaction({ domain: 'live', reference: expected.reference }), expected)).toBe('mismatch')
  })
})

describe('Paystack webhook signatures', () => {
  it('validates the timestamped signature against the untouched body and rejects stale or modified payloads', () => {
    const timestamp = 1_795_780_000
    const body = Buffer.from('{"event":"charge.success","data":{"reference":"mp_testreference"}}')
    const digest = createHmac('sha512', webhookSecret).update(`${timestamp}.`).update(body).digest('hex')
    const header = `t=${timestamp},v1=whk_test:${digest}`
    const env = { PAYSTACK_WEBHOOK_SECRET: webhookSecret }

    expect(verifyPaystackWebhookSignature(body, { paystackSignature: header }, env, timestamp)).toBe(true)
    expect(verifyPaystackWebhookSignature(body, { paystackSignature: header }, env, timestamp + 301)).toBe(false)
    expect(verifyPaystackWebhookSignature(Buffer.from(`${body.toString()} `), { paystackSignature: header }, env, timestamp)).toBe(false)
    expect(verifyPaystackWebhookSignature(body, { paystackSignature: `t=${timestamp},v1=bad` }, env, timestamp)).toBe(false)
  })

  it('allows legacy signatures only when the explicit test-mode compatibility flag is enabled', () => {
    const body = Buffer.from('{"event":"charge.failed"}')
    const signature = createHmac('sha512', testSecret).update(body).digest('hex')
    const headers = { legacySignature: signature }

    expect(verifyPaystackWebhookSignature(body, headers, {
      PAYSTACK_SECRET_KEY: testSecret,
      PAYSTACK_ALLOW_LEGACY_WEBHOOK_SIGNATURE: 'false',
    })).toBe(false)
    expect(verifyPaystackWebhookSignature(body, headers, {
      PAYSTACK_SECRET_KEY: testSecret,
      PAYSTACK_ALLOW_LEGACY_WEBHOOK_SIGNATURE: 'true',
    })).toBe(true)
  })
})
