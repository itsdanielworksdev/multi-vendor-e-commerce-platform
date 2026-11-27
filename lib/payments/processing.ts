import { createAdminClient } from '@/lib/supabase/admin'
import {
  classifyPaystackTransaction,
  normalizeTransactionId,
  verifyPaystackTransaction,
  type PaystackTransaction,
} from '@/lib/payments/paystack'

export type PaymentState = 'succeeded' | 'failed' | 'pending' | 'refund_required' | 'not_found' | 'mismatch'

type Attempt = {
  id: string
  order_id: string
  buyer_id: string
  reference: string
  amount_kobo: string | number
  currency: string
  status: string
}

export async function verifyAndRecordPaystackReference(input: {
  reference: string
  buyerId?: string
  eventType?: 'charge.success' | 'charge.failed'
}): Promise<PaymentState> {
  const admin = createAdminClient()
  let attemptQuery = admin.from('payment_attempts')
    .select('id,order_id,buyer_id,reference,amount_kobo,currency,status')
    .eq('reference', input.reference)
  if (input.buyerId) attemptQuery = attemptQuery.eq('buyer_id', input.buyerId)

  const { data: attempt, error: attemptError } = await attemptQuery.maybeSingle()
  if (attemptError) throw new Error('Payment record could not be loaded.')
  if (!attempt) return 'not_found'

  const typedAttempt = attempt as Attempt
  const transaction: PaystackTransaction = await verifyPaystackTransaction(input.reference)
  const expected = {
    reference: typedAttempt.reference,
    amountKobo: String(typedAttempt.amount_kobo),
    currency: typedAttempt.currency,
  }
  const outcome = classifyPaystackTransaction(transaction, expected)
  if (outcome === 'reversed') {
    const { data: reversalState, error: reversalError } = await admin.rpc('record_paystack_reversal', {
      p_reference: typedAttempt.reference,
      p_transaction_id: normalizeTransactionId(transaction.id),
      p_paid_at: transaction.paid_at && Number.isFinite(Date.parse(transaction.paid_at))
        ? new Date(transaction.paid_at).toISOString()
        : null,
      p_event_type: input.eventType ?? null,
    })
    if (reversalError) throw new Error('Reversed payment could not be recorded.')
    return reversalState as PaymentState
  }

  const providerStatus = ['success', 'failed', 'abandoned', 'pending'].includes(transaction.status)
    ? transaction.status
    : 'pending'

  if (outcome === 'mismatch' && providerStatus !== 'success') return 'mismatch'

  const amount = String(transaction.amount)
  if (!/^\d+$/.test(amount)) return 'mismatch'
  const transactionId = normalizeTransactionId(transaction.id)
  const paidAt = transaction.paid_at && Number.isFinite(Date.parse(transaction.paid_at))
    ? new Date(transaction.paid_at).toISOString()
    : null

  const { data: state, error: recordError } = await admin.rpc('record_paystack_verification', {
    p_reference: typedAttempt.reference,
    p_actual_reference: transaction.reference,
    p_transaction_id: transactionId,
    p_domain: transaction.domain,
    p_status: providerStatus,
    p_amount_kobo: amount,
    p_currency: transaction.currency,
    p_paid_at: paidAt,
    p_event_type: input.eventType ?? null,
  })
  if (recordError) throw new Error('Verified payment could not be recorded.')
  return state as PaymentState
}
