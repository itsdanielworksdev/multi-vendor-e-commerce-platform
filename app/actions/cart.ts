'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import type { AuthActionState } from '@/components/auth/auth-form'

function text(formData: FormData, key: string, max: number) {
  const value = formData.get(key)
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

async function signedInClient() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user ? { supabase, user } : null
}

export async function addCartItemAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const productId = text(formData, 'product_id', 36)
  const quantity = Number(formData.get('quantity') ?? 1)
  if (!/^[0-9a-f-]{36}$/i.test(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) return { kind: 'error', message: 'Choose a valid quantity.' }
  const session = await signedInClient()
  if (!session) return { kind: 'error', message: 'Sign in to add items to your bag.' }
  const { error } = await session.supabase.rpc('add_cart_item', { p_product_id: productId, p_quantity: quantity })
  if (error) {
    const message = error.code === '23514' ? 'That quantity is above the available stock.' : error.code === 'P0002' ? 'This product is no longer available.' : 'We couldn’t add this item. Please try again.'
    return { kind: 'error', message }
  }
  revalidatePath('/cart')
  revalidatePath('/checkout')
  return { kind: 'success', message: 'Added to your bag.' }
}

export async function updateCartItemAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const itemId = text(formData, 'item_id', 36)
  const quantity = Number(formData.get('quantity'))
  if (!/^[0-9a-f-]{36}$/i.test(itemId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    return { kind: 'error', message: 'Choose a valid quantity.' }
  }
  const session = await signedInClient()
  if (!session) return { kind: 'error', message: 'Sign in to update your bag.' }
  const { data: item, error: itemError } = await session.supabase.from('cart_items')
    .select('id,product_id').eq('id', itemId).maybeSingle()
  if (itemError) return { kind: 'error', message: 'We couldn’t load this bag item. Refresh and try again.' }
  if (!item) return { kind: 'error', message: 'This item is no longer in your bag.' }
  const { data: product, error: productError } = await session.supabase.from('products')
    .select('inventory_count,status').eq('id', item.product_id).maybeSingle()
  if (productError) return { kind: 'error', message: 'We couldn’t check current stock. Refresh and try again.' }
  if (!product || product.status !== 'active') return { kind: 'error', message: 'This product is no longer available.' }
  if (quantity > Math.min(product.inventory_count, 100)) {
    return { kind: 'error', message: 'That quantity is above the available stock.' }
  }
  const { error: updateError } = await session.supabase.from('cart_items').update({
    quantity,
    updated_at: new Date().toISOString(),
  }).eq('id', itemId)
  if (updateError) return { kind: 'error', message: 'We couldn’t update this item. Refresh and try again.' }
  revalidatePath('/cart')
  revalidatePath('/checkout')
  return { kind: 'success', message: 'Quantity updated.' }
}

export async function removeCartItemAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const itemId = text(formData, 'item_id', 36)
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) return { kind: 'error', message: 'Choose a valid bag item.' }
  const session = await signedInClient()
  if (!session) return { kind: 'error', message: 'Sign in to update your bag.' }
  const { error } = await session.supabase.from('cart_items').delete().eq('id', itemId)
  if (error) return { kind: 'error', message: 'We couldn’t remove this item. Refresh and try again.' }
  revalidatePath('/cart')
  revalidatePath('/checkout')
  return { kind: 'success', message: 'Item removed from your bag.' }
}

export async function saveAddressAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const fields = {
    recipient_name: text(formData, 'recipient_name', 160),
    phone: text(formData, 'phone', 32),
    address_line1: text(formData, 'address_line1', 240),
    address_line2: text(formData, 'address_line2', 240) || null,
    city: text(formData, 'city', 120),
    region: text(formData, 'region', 120),
    postal_code: text(formData, 'postal_code', 32),
    country: text(formData, 'country', 80),
  }
  if (Object.entries(fields).some(([key, value]) => key !== 'address_line2' && (!value || value.length < (key === 'country' ? 2 : 1)))) return { kind: 'error', message: 'Complete each required address field.' }
  const session = await signedInClient()
  if (!session) return { kind: 'error', message: 'Sign in to save a delivery address.' }
  const { count } = await session.supabase.from('customer_addresses').select('id', { count: 'exact', head: true }).eq('user_id', session.user.id)
  const { error } = await session.supabase.from('customer_addresses').insert({ ...fields, user_id: session.user.id, is_default: count === 0 })
  if (error) return { kind: 'error', message: 'We couldn’t save that address. Check the details and try again.' }
  revalidatePath('/checkout')
  return { kind: 'success', message: 'Delivery address saved.' }
}
