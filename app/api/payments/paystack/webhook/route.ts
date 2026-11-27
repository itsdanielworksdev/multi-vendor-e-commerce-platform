import { NextResponse } from 'next/server'
import { isPaystackCheckoutEnabled, parsePaystackJson, verifyPaystackWebhookSignature } from '@/lib/payments/paystack'
import { verifyAndRecordPaystackReference } from '@/lib/payments/processing'

type PaystackWebhook = {
  event?: string
  data?: { reference?: unknown }
}

export async function POST(request: Request) {
  if (!isPaystackCheckoutEnabled()) {
    return NextResponse.json({ code: 'CHECKOUT_PAUSED' }, { status: 503 })
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > 100_000) return NextResponse.json({ error: 'Payload too large.' }, { status: 413 })
  const reader = request.body?.getReader()
  if (!reader) return NextResponse.json({ error: 'Invalid webhook body.' }, { status: 400 })
  const chunks: Uint8Array[] = []
  let bodySize = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    bodySize += value.byteLength
    if (bodySize > 100_000) {
      await reader.cancel()
      return NextResponse.json({ error: 'Payload too large.' }, { status: 413 })
    }
    chunks.push(value)
  }
  const rawBody = Buffer.concat(chunks, bodySize)

  const validSignature = verifyPaystackWebhookSignature(rawBody, {
    paystackSignature: request.headers.get('paystack-signature'),
    legacySignature: request.headers.get('x-paystack-signature'),
  })
  if (!validSignature) return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 })

  let event: PaystackWebhook
  try {
    event = parsePaystackJson<PaystackWebhook>(rawBody.toString('utf8'))
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 })
  }
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 })
  }

  if (event.event !== 'charge.success' && event.event !== 'charge.failed') {
    return NextResponse.json({ received: true })
  }
  if (typeof event.data?.reference !== 'string' || !/^[A-Za-z0-9.=-]{1,100}$/.test(event.data.reference)) {
    return NextResponse.json({ error: 'Invalid payment reference.' }, { status: 400 })
  }

  try {
    const status = await verifyAndRecordPaystackReference({
      reference: event.data.reference,
      eventType: event.event,
    })
    if (status === 'not_found') return NextResponse.json({ received: true })
    return NextResponse.json({ received: true, status })
  } catch {
    return NextResponse.json({ error: 'Payment verification is temporarily unavailable.' }, { status: 503 })
  }
}
