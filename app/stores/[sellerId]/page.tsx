import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { SellerStoreError, SellerStorefront } from '@/components/seller/seller-storefront'
import { getDemoProductsBySeller, getDemoSellerBySlug } from '@/lib/marketplace/demo-fixtures'
import { marketplaceDemoEnabled } from '@/lib/marketplace/demo-mode'

type StoreParams = {
  params: Promise<{ sellerId: string }>
  searchParams: Promise<{ page?: string | string[] }>
}

const pageSize = 12

export const metadata: Metadata = { title: 'Independent maker store | MarketPlace' }

export default async function PublicSellerStorePage({ params, searchParams }: StoreParams) {
  const [{ sellerId }, query] = await Promise.all([params, searchParams])
  if (marketplaceDemoEnabled()) {
    const demoSeller = getDemoSellerBySlug(sellerId)
    if (!demoSeller) notFound()
    const products = getDemoProductsBySeller(demoSeller.id)
    return <SellerStorefront seller={demoSeller} products={products} productCount={products.length} currentPage={1} pageCount={1} unavailable={false} demoMode />
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sellerId)) notFound()

  const rawPage = typeof query.page === 'string' && /^\d+$/.test(query.page) ? Number(query.page) : 1
  const requestedPage = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const supabase = await createClient()
  const [{ data: sellers, error: sellerError }, { count, error: countError }] = await Promise.all([
    supabase.rpc('get_public_seller_profiles', { p_seller_ids: [sellerId] }),
    supabase.from('products').select('id', { count: 'exact', head: true }).eq('seller_id', sellerId).eq('status', 'active'),
  ])

  if (sellerError) {
    console.error('[store] Seller profile query failed:', sellerError.code ?? 'unknown')
    return <SellerStoreError />
  }

  const seller = sellers?.[0]
  if (!seller) notFound()

  if (countError) {
    console.error('[store] Product count query failed:', countError.code ?? 'unknown')
    return <SellerStorefront seller={seller} products={[]} productCount={0} currentPage={1} pageCount={1} unavailable />
  }

  const productCount = count ?? 0
  const pageCount = Math.max(1, Math.ceil(productCount / pageSize))
  if (requestedPage > pageCount) redirect(`/stores/${sellerId}?page=${pageCount}`)

  const from = (requestedPage - 1) * pageSize
  const to = from + pageSize - 1
  const { data: products, error: productsError } = await supabase.from('products')
    .select('id, name, slug, description, price, currency, inventory_count, image_url')
    .eq('seller_id', sellerId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .range(from, to)

  if (productsError) console.error('[store] Product query failed:', productsError.code ?? 'unknown')

  return <SellerStorefront
    seller={seller}
    products={products ?? []}
    productCount={productCount}
    currentPage={requestedPage}
    pageCount={pageCount}
    unavailable={Boolean(productsError)}
  />
}
