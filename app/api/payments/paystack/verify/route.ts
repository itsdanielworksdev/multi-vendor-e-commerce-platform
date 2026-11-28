import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isPaystackCheckoutEnabled } from '@/lib/payments/paystack'
import { verifyAndRecordPaystackReference } from '@/lib/payments/processing'

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }
  if (!isPaystackCheckoutEnabled()) {
    return NextResponse.json({ code: 'CHECKOUT_PAUSED', message: 'Checkout is paused pending local database validation and explicit test-mode approval. No charge has been initiated.' }, { status: 503 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to verify this payment.' }, { status: 401 })

  let input: { reference?: unknown }
  try {
    input = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
  if (typeof input.reference !== 'string' || !/^[A-Za-z0-9.=-]{1,100}$/.test(input.reference)) {
    return NextResponse.json({ error: 'A valid payment reference is required.' }, { status: 400 })
  }

  try {
    const status = await verifyAndRecordPaystackReference({ reference: input.reference, buyerId: user.id })
    if (status === 'not_found') return NextResponse.json({ error: 'Payment was not found.' }, { status: 404 })
    if (status === 'mismatch') return NextResponse.json({ status, message: 'Payment details need review. Your order has not been fulfilled.' }, { status: 409 })
    return NextResponse.json({ status })
  } catch {
    return NextResponse.json({ error: 'We could not verify the payment yet. Try again shortly.' }, { status: 503 })
  }
}
