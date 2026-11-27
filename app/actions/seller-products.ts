'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createMarketplaceSlug, sellerProductSchema } from '@/lib/marketplace/product-rules'
import type { AuthActionState } from '@/components/auth/auth-form'

function text(formData: FormData, key: string, max = 10_000) {
  const value = formData.get(key)
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

async function getApprovedSeller() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const [{ data: profile }, { data: seller }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase.from('seller_profiles').select('status').eq('id', user.id).maybeSingle(),
  ])

  return profile?.role === 'seller' && seller?.status === 'approved' ? { supabase, user } : null
}

function parseProduct(formData: FormData) {
  return sellerProductSchema.safeParse({
    name: text(formData, 'name', 160),
    categoryId: text(formData, 'category_id', 36),
    description: text(formData, 'description'),
    price: text(formData, 'price', 32),
    inventoryCount: text(formData, 'inventory_count', 12),
  })
}

async function activeCategoryExists(supabase: Awaited<ReturnType<typeof createClient>>, categoryId: string) {
  const { data } = await supabase.from('categories').select('id').eq('id', categoryId).eq('is_active', true).maybeSingle()
  return Boolean(data)
}

export async function createSellerProductAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = parseProduct(formData)
  if (!parsed.success) return { kind: 'error', message: 'Check the name, category, price, and inventory values.' }

  const seller = await getApprovedSeller()
  if (!seller) return { kind: 'error', message: 'An approved seller account is required to create a listing.' }
  if (!(await activeCategoryExists(seller.supabase, parsed.data.categoryId))) {
    return { kind: 'error', message: 'Choose an active marketplace category.' }
  }

  const { data, error } = await seller.supabase.from('products').insert({
    seller_id: seller.user.id,
    category_id: parsed.data.categoryId,
    name: parsed.data.name,
    slug: createProductSlug(parsed.data.name),
    description: parsed.data.description,
    price: parsed.data.price,
    currency: 'NGN',
    inventory_count: parsed.data.inventoryCount,
  }).select('id').single()

  if (error || !data) {
    console.error('[seller] Product creation failed:', error?.code ?? 'unknown')
    return { kind: 'error', message: 'We could not create this listing. Check the details and try again.' }
  }

  revalidatePath('/seller/dashboard')
  revalidatePath('/seller/products')
  revalidatePath('/')
  redirect('/seller/products')
}

export async function archiveSellerProductAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const productId = text(formData, 'product_id', 36)
  if (!/^[0-9a-f-]{36}$/i.test(productId)) return { kind: 'error', message: 'Choose a valid listing.' }

  const seller = await getApprovedSeller()
  if (!seller) return { kind: 'error', message: 'An approved seller account is required to archive a listing.' }

  const { data: product, error } = await seller.supabase.from('products').update({
    status: 'archived',
    updated_at: new Date().toISOString(),
  }).eq('id', productId).eq('seller_id', seller.user.id).select('slug').maybeSingle()

  if (error || !product) {
    console.error('[seller] Product archive failed:', error?.code ?? 'not_found')
    return { kind: 'error', message: 'We could not archive this listing. Confirm it still belongs to your store and try again.' }
  }

  revalidatePath('/seller/dashboard')
  revalidatePath('/seller/products')
  revalidatePath(`/products/${product.slug}`)
  revalidatePath(`/stores/${seller.user.id}`)
  revalidatePath('/')
  return { kind: 'success', message: 'Listing archived. Historical order records remain intact.' }
}

export async function updateSellerProductAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const productId = text(formData, 'product_id', 36)
  const status = text(formData, 'status', 16)
  if (!/^[0-9a-f-]{36}$/i.test(productId) || !['draft', 'active', 'archived'].includes(status)) {
    return { kind: 'error', message: 'Choose a valid listing status.' }
  }

  const parsed = parseProduct(formData)
  if (!parsed.success) return { kind: 'error', message: 'Check the name, category, price, and inventory values.' }

  const seller = await getApprovedSeller()
  if (!seller) return { kind: 'error', message: 'An approved seller account is required to edit listings.' }
  if (!(await activeCategoryExists(seller.supabase, parsed.data.categoryId))) {
    return { kind: 'error', message: 'Choose an active marketplace category.' }
  }

  const { data: product } = await seller.supabase.from('products').select('slug').eq('id', productId).eq('seller_id', seller.user.id).maybeSingle()
  if (!product) return { kind: 'error', message: 'This listing could not be found in your catalog.' }

  const { error } = await seller.supabase.from('products').update({
    category_id: parsed.data.categoryId,
    name: parsed.data.name,
    description: parsed.data.description,
    price: parsed.data.price,
    inventory_count: parsed.data.inventoryCount,
    status,
    updated_at: new Date().toISOString(),
  }).eq('id', productId).eq('seller_id', seller.user.id)

  if (error) {
    console.error('[seller] Product update failed:', error.code ?? 'unknown')
    return { kind: 'error', message: 'We could not save this listing. Please try again.' }
  }

  revalidatePath('/seller/dashboard')
  revalidatePath('/seller/products')
  revalidatePath(`/products/${product.slug}`)
  revalidatePath(`/stores/${seller.user.id}`)
  revalidatePath('/')
  return { kind: 'success', message: 'Listing saved.' }
}

function createProductSlug(name: string) {
  return createMarketplaceSlug(name, randomUUID().slice(0, 8), 'product')
}
