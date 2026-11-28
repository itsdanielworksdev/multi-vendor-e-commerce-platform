import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { initializePaystackTransaction, isPaystackCheckoutEnabled, toNgnKobo } from '@/lib/payments/paystack'

function sameOrigin(request: Request) {
  return request.headers.get('origin') === new URL(request.url).origin
}

function pausedResponse() {
  return NextResponse.json({
    code: 'CHECKOUT_PAUSED',
    message: 'Checkout is paused pending local database validation and explicit test-mode approval. No charge has been initiated.'
  }, { status: 503 })
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  if (!isPaystackCheckoutEnabled()) return pausedResponse()

  let input: { addressId?: unknown }
  try {
    input = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const addressId = input.addressId
  const idempotencyKey = request.headers.get('idempotency-key')
  if (typeof addressId !== 'string' || !/^[0-9a-f-]{36}$/i.test(addressId)
    || !idempotencyKey || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
    return NextResponse.json({ error: 'A valid address and idempotency key are required.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 })
  if (!user.email) return NextResponse.json({ error: 'Your account needs an email address to continue.' }, { status: 400 })

  const { data: orderId, error: reservationError } = await supabase.rpc('create_inventory_reservation', {
    p_address_id: addressId,
    p_idempotency_key: idempotencyKey,
  })
  if (reservationError || !orderId) {
    return NextResponse.json({ error: 'Your items could not be reserved. Review your bag and try again.' }, { status: 409 })
  }

  const cancelReservation = async () => {
    await supabase.rpc('cancel_inventory_reservation', { p_order_id: orderId })
  }

  const { data: order, error: orderError } = await supabase.from('orders')
    .select('id,buyer_id,total,currency,status,inventory_reservation_state,reservation_expires_at')
    .eq('id', orderId)
    .eq('buyer_id', user.id)
    .maybeSingle()

  if (orderError || !order || order.status !== 'pending' || order.inventory_reservation_state !== 'reserved') {
    return NextResponse.json({ error: 'This reservation is no longer available. Start checkout again.' }, { status: 409 })
  }
  if (!order.reservation_expires_at || Date.parse(order.reservation_expires_at) <= Date.now()) {
    await cancelReservation()
    return NextResponse.json({ error: 'Your reservation expired. Start checkout again.' }, { status: 409 })
  }
  if (order.currency !== 'NGN') {
    await cancelReservation()
    return pausedResponse()
  }

  let amountKobo: string
  try {
    amountKobo = toNgnKobo(order.total, order.currency)
  } catch {
    await cancelReservation()
    return NextResponse.json({ error: 'This order cannot be priced safely for Paystack.' }, { status: 409 })
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    await cancelReservation()
    return NextResponse.json({ error: 'Checkout is temporarily unavailable.' }, { status: 503 })
  }
  const { data: existing, error: existingError } = await admin.from('payment_attempts')
    .select('reference,authorization_url,status')
    .eq('order_id', order.id)
    .eq('buyer_id', user.id)
    .maybeSingle()

  if (existingError) {
    await cancelReservation()
    return NextResponse.json({ error: 'Checkout is temporarily unavailable.' }, { status: 503 })
  }
  if (existing) {
    if (existing.status === 'pending' && existing.authorization_url) {
      return NextResponse.json({ reference: existing.reference, authorizationUrl: existing.authorization_url, status: existing.status })
    }
    return NextResponse.json({ error: 'This payment attempt is already being processed. Use a new checkout attempt if it did not complete.' }, { status: 409 })
  }

  const reference = `mp-${randomUUID().replaceAll('-', '')}`
  const attemptId = randomUUID()
  const { error: insertError } = await admin.from('payment_attempts').insert({
    id: attemptId,
    order_id: order.id,
    buyer_id: user.id,
    reference,
    amount_kobo: amountKobo,
    currency: 'NGN',
    status: 'initializing',
  })

  if (insertError) {
    const { data: racedAttempt } = await admin.from('payment_attempts')
      .select('reference,authorization_url,status')
      .eq('order_id', order.id)
      .eq('buyer_id', user.id)
      .maybeSingle()
    if (racedAttempt?.status === 'pending' && racedAttempt.authorization_url) {
      return NextResponse.json({ reference: racedAttempt.reference, authorizationUrl: racedAttempt.authorization_url, status: racedAttempt.status })
    }
    if (!racedAttempt) await cancelReservation()
    return NextResponse.json({ error: 'Checkout is temporarily unavailable. Start a new checkout attempt.' }, { status: 409 })
  }

  try {
    const initialized = await initializePaystackTransaction({
      email: user.email,
      amountKobo,
      reference,
      orderId: order.id,
    })
    const { data: updated, error: updateError } = await admin.from('payment_attempts')
      .update({ authorization_url: initialized.authorizationUrl, status: 'pending', updated_at: new Date().toISOString() })
      .eq('id', attemptId)
      .eq('status', 'initializing')
      .select('status')
      .maybeSingle()
    if (updateError) throw new Error('Payment attempt could not be saved.')
    if (!updated) {
      const { data: latest, error: latestError } = await admin.from('payment_attempts')
        .select('status')
        .eq('id', attemptId)
        .maybeSingle()
      if (latestError) throw new Error('Payment attempt status could not be read.')
      if (latest?.status === 'succeeded') return NextResponse.json({ reference, status: 'succeeded' })
      throw new Error('Payment attempt changed before initialization completed.')
    }
    return NextResponse.json({ reference, authorizationUrl: initialized.authorizationUrl, status: 'pending' })
  } catch {
    await admin.from('payment_attempts')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('reference', reference)
      .eq('status', 'initializing')
    await cancelReservation()
    return NextResponse.json({ error: 'Payment setup could not be confirmed. No checkout link was returned; check order history before retrying.' }, { status: 502 })
  }
}
