'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createMarketplaceSlug } from '@/lib/marketplace/product-rules'
import type { AuthActionState } from '@/components/auth/auth-form'
import { z } from 'zod'

function text(formData: FormData, key: string, max = 500) {
  const value = formData.get(key)
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

async function adminClient() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  return profile?.role === 'admin' ? supabase : null
}

const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500),
  position: z.string().regex(/^(?:0|[1-9]\d{0,5})$/).transform(Number),
})

export async function createCategoryAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = categorySchema.safeParse({
    name: text(formData, 'name', 80),
    description: text(formData, 'description', 500),
    position: text(formData, 'position', 6),
  })
  if (!parsed.success) return { kind: 'error', message: 'Enter a category name, description, and valid position.' }

  const supabase = await adminClient()
  if (!supabase) return { kind: 'error', message: 'Administrator permission is required.' }

  const { error } = await supabase.from('categories').insert({
    name: parsed.data.name,
    description: parsed.data.description,
    position: parsed.data.position,
    slug: createMarketplaceSlug(parsed.data.name, randomUUID().slice(0, 8), 'category'),
  })
  if (error) {
    console.error('[admin] Category creation failed:', error?.code ?? 'unknown')
    return { kind: 'error', message: 'We could not create this category. Please try again.' }
  }

  revalidatePath('/admin')
  revalidatePath('/')
  return { kind: 'success', message: 'Category created.' }
}

export async function updateCategoryAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = z.object({
    id: z.string().uuid(),
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(500),
    position: z.string().regex(/^(?:0|[1-9]\d{0,5})$/).transform(Number),
    isActive: z.enum(['true', 'false']).transform((value) => value === 'true'),
  }).safeParse({
    id: text(formData, 'category_id', 36),
    name: text(formData, 'name', 80),
    description: text(formData, 'description', 500),
    position: text(formData, 'position', 6),
    isActive: text(formData, 'is_active', 5),
  })
  if (!parsed.success) return { kind: 'error', message: 'Check the category details and visibility.' }

  const supabase = await adminClient()
  if (!supabase) return { kind: 'error', message: 'Administrator permission is required.' }

  const { data: updatedCategory, error } = await supabase.from('categories').update({
    name: parsed.data.name,
    description: parsed.data.description,
    position: parsed.data.position,
    is_active: parsed.data.isActive,
  }).eq('id', parsed.data.id).select('id').maybeSingle()
  if (error || !updatedCategory) {
    console.error('[admin] Category update failed:', error?.code ?? 'unknown')
    return { kind: 'error', message: 'We could not save this category. Please try again.' }
  }

  revalidatePath('/admin')
  revalidatePath('/')
  return { kind: 'success', message: 'Category saved.' }
}

export async function moderateProductAction(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = z.object({
    id: z.string().uuid(),
    status: z.enum(['draft', 'active', 'archived']),
    inventoryCount: z.string().regex(/^(?:0|[1-9]\d{0,9})$/).transform(Number).refine((value) => value <= 2_147_483_647),
  }).safeParse({
    id: text(formData, 'product_id', 36),
    status: text(formData, 'status', 16),
    inventoryCount: text(formData, 'inventory_count', 10),
  })
  if (!parsed.success) return { kind: 'error', message: 'Choose a valid status and non-negative inventory amount.' }

  const supabase = await adminClient()
  if (!supabase) return { kind: 'error', message: 'Administrator permission is required.' }

  const { data: product } = await supabase.from('products').select('seller_id,category_id').eq('id', parsed.data.id).maybeSingle()
  if (!product) return { kind: 'error', message: 'This product could not be found.' }

  if (parsed.data.status === 'active') {
    const [{ data: seller }, { data: profile }, { data: category }] = await Promise.all([
      supabase.from('seller_profiles').select('status').eq('id', product.seller_id).maybeSingle(),
      supabase.from('profiles').select('role').eq('id', product.seller_id).maybeSingle(),
      supabase.from('categories').select('is_active').eq('id', product.category_id).maybeSingle(),
    ])
    if (seller?.status !== 'approved' || profile?.role !== 'seller' || !category?.is_active) {
      return { kind: 'error', message: 'A product can be published only for an approved seller and active category.' }
    }
  }

  const { data: updatedProduct, error } = await supabase.from('products').update({
    status: parsed.data.status,
    inventory_count: parsed.data.inventoryCount,
    updated_at: new Date().toISOString(),
  }).eq('id', parsed.data.id).select('id').maybeSingle()
  if (error || !updatedProduct) {
    console.error('[admin] Product moderation failed:', error?.code ?? 'unknown')
    return { kind: 'error', message: 'We could not update this product. Please try again.' }
  }

  revalidatePath('/admin')
  revalidatePath('/seller/dashboard')
  revalidatePath('/seller/products')
  revalidatePath('/')
  return { kind: 'success', message: 'Product inventory and status saved.' }
}
