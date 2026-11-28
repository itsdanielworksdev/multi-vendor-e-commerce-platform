'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import type { AuthActionState } from '@/components/auth/auth-form'

function formText(formData: FormData, key: string, maxLength: number) {
  const value = formData.get(key)
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

export async function advanceDemoFulfillmentAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const orderItemId = formText(formData, 'order_item_id', 36)
  const nextStatus = formText(formData, 'next_status', 16)
  const trackingCarrier = formText(formData, 'tracking_carrier', 60)
  const trackingNumber = formText(formData, 'tracking_number', 80)

  if (!/^[0-9a-f-]{36}$/i.test(orderItemId) || !['processing', 'shipped', 'delivered'].includes(nextStatus)) {
    return { kind: 'error', message: 'Choose a valid fulfillment update.' }
  }
  if (nextStatus === 'shipped' && (!trackingCarrier || !trackingNumber)) {
    return { kind: 'error', message: 'Add the carrier and tracking number before marking this item shipped.' }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { kind: 'error', message: 'Sign in with an approved seller account to update fulfillment.' }

  const [{ data: profile }, { data: seller }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase.from('seller_profiles').select('status').eq('id', user.id).maybeSingle(),
  ])
  if (profile?.role !== 'seller' || seller?.status !== 'approved') {
    return { kind: 'error', message: 'An approved seller account is required to update fulfillment.' }
  }

  const { error } = await supabase.rpc('advance_demo_order_fulfillment', {
    p_order_item_id: orderItemId,
    p_next_status: nextStatus,
    p_tracking_carrier: trackingCarrier || null,
    p_tracking_number: trackingNumber || null,
  })
  if (error) {
    console.error('[seller] Demo fulfillment update failed:', error.code ?? 'unknown')
    return { kind: 'error', message: 'This item could not be updated. Refresh the queue and confirm its status.' }
  }

  revalidatePath('/seller/orders')
  revalidatePath('/seller/dashboard')
  revalidatePath('/account/orders')
  revalidatePath('/admin')
  return { kind: 'success', message: 'Demo fulfillment updated. No payment was processed.' }
}
