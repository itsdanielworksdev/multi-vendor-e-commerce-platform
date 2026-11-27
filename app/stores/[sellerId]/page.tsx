import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { SellerStorefront } from '@/components/seller/seller-storefront'

type StoreParams = { params: Promise<{ sellerId: string }> }

export const metadata: Metadata = { title: 'Independent maker store | MarketPlace' }

export default async function PublicSellerStorePage({ params }: StoreParams) {
  const { sellerId } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sellerId)) notFound()

  const supabase = await createClient()
  const [{ data: sellers, error: sellerError }, { data: products, error: productsError }] = await Promise.all([
    supabase.rpc('get_public_seller_profiles', { p_seller_ids: [sellerId] }),
    supabase.from('products').select('id, name, slug, description, price, currency, inventory_count, image_url').eq('seller_id', sellerId).eq('status', 'active').order('created_at', { ascending: false }),
  ])
  const seller = sellers?.[0]
  if (!seller) notFound()

  return <SellerStorefront seller={seller} products={products ?? []} unavailable={Boolean(sellerError || productsError)} />
}
