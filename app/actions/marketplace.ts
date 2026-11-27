'use server'

import { createClient } from '@/lib/supabase/server'
import type { AuthActionState } from '@/components/auth/auth-form'
import { z } from 'zod'
import { revalidatePath } from 'next/cache'

function text(formData: FormData, key: string) {
  const value = formData.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

async function getCurrentRole() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { supabase, user: null, role: null }
  const { data: profile, error } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (error) return { supabase, user, role: null }
  return { supabase, user, role: profile?.role ?? null }
}

export async function updateProfileAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = z.object({
    displayName: z.string().trim().min(1).max(120),
    phone: z.string().trim().max(32),
  }).safeParse({
    displayName: text(formData, 'display_name'),
    phone: text(formData, 'phone'),
  })
  if (!parsed.success) return { kind: 'error', message: 'Name is required and must be 120 characters or fewer.' }

  const { supabase, user } = await getCurrentRole()
  if (!user) return { kind: 'error', message: 'Please sign in again to update your profile.' }
  const { error } = await supabase.from('profiles').update({
    display_name: parsed.data.displayName,
    phone: parsed.data.phone || null,
  }).eq('id', user.id)
  if (error) {
    console.error('[profile] Update failed:', error.code ?? 'unknown')
    return { kind: 'error', message: 'We could not save your profile. Please try again.' }
  }
  revalidatePath('/account')
  return { kind: 'success', message: 'Your profile is saved.' }
}

export async function applyForSellerAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = z.object({
    storeName: z.string().trim().min(2).max(120),
    biography: z.string().trim().max(2000),
  }).safeParse({
    storeName: text(formData, 'store_name'),
    biography: text(formData, 'biography'),
  })
  if (!parsed.success) return { kind: 'error', message: 'Enter a store name between 2 and 120 characters.' }

  const { supabase, user, role } = await getCurrentRole()
  if (!user) return { kind: 'error', message: 'Please sign in again to submit an application.' }
  if (role !== 'customer') return { kind: 'error', message: 'Only customer accounts can submit a seller application.' }

  const { error } = await supabase.from('seller_profiles').insert({
    id: user.id,
    store_name: parsed.data.storeName,
    biography: parsed.data.biography,
  })
  if (error) {
    if (error.code === '23505') return { kind: 'error', message: 'A seller application already exists for this account.' }
    console.error('[seller] Application failed:', error.code ?? 'unknown')
    return { kind: 'error', message: 'We could not submit your application. Please try again.' }
  }
  revalidatePath('/account')
  return { kind: 'success', message: 'Your application has been submitted for review.' }
}

export async function setMarketplaceRoleAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = z.object({
    userId: z.string().uuid(),
    role: z.enum(['customer', 'seller', 'admin']),
  }).safeParse({ userId: text(formData, 'user_id'), role: text(formData, 'role') })
  if (!parsed.success) return { kind: 'error', message: 'Choose a valid account and role.' }

  const { supabase, role } = await getCurrentRole()
  if (role !== 'admin') return { kind: 'error', message: 'Administrator permission is required.' }
  const { error } = await supabase.rpc('set_marketplace_role', {
    p_user_id: parsed.data.userId,
    p_role: parsed.data.role,
  })
  if (error) {
    console.error('[admin] Role update failed:', error.code ?? 'unknown')
    return { kind: 'error', message: 'Role change was not accepted. Confirm the seller is approved before assigning seller access.' }
  }
  revalidatePath('/admin')
  revalidatePath('/account')
  return { kind: 'success', message: 'Account role updated.' }
}

export async function reviewSellerApplicationAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = z.object({
    sellerId: z.string().uuid(),
    decision: z.enum(['approve', 'reject']),
  }).safeParse({ sellerId: text(formData, 'seller_id'), decision: text(formData, 'decision') })
  if (!parsed.success) return { kind: 'error', message: 'Choose a valid seller application.' }

  const { supabase, role } = await getCurrentRole()
  if (role !== 'admin') return { kind: 'error', message: 'Administrator permission is required.' }
  const { error } = await supabase.rpc('review_seller_application', {
    p_seller_id: parsed.data.sellerId,
    p_approved: parsed.data.decision === 'approve',
  })
  if (error) {
    console.error('[admin] Seller review failed:', error.code ?? 'unknown')
    return { kind: 'error', message: 'We could not update this application. Please refresh and try again.' }
  }
  revalidatePath('/admin')
  revalidatePath('/account')
  revalidatePath('/seller/dashboard')
  return { kind: 'success', message: `Seller application ${parsed.data.decision === 'approve' ? 'approved' : 'rejected'}.` }
}
