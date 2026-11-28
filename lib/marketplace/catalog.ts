import { createClient } from '@/lib/supabase/server'
import { demoCategories, demoProducts, getDemoProductBySlug } from './demo-fixtures'
import { marketplaceDemoEnabled } from './demo-mode'

export type CatalogCategory = { id: string; name: string; slug: string }
export type PublicSeller = { id: string; store_name: string; biography: string; store_slug?: string }
export type CatalogProduct = {
  id: string
  seller_id: string
  category_id: string
  name: string
  slug: string
  description: string
  price: string
  currency: string
  inventory_count: number
  reserved_count: number
  image_url: string | null
  created_at: string
  category: CatalogCategory | null
  seller: PublicSeller | null
}

type CatalogProductRecord = Omit<CatalogProduct, 'category' | 'seller' | 'reserved_count'> & { reserved_count?: number }

const productFields = 'id,seller_id,category_id,name,slug,description,price,currency,inventory_count,reserved_count,image_url,created_at'
const legacyProductFields = 'id,seller_id,category_id,name,slug,description,price,currency,inventory_count,image_url,created_at'

export async function getPublicCatalog() {
  if (marketplaceDemoEnabled()) return { products: demoProducts, categories: demoCategories, error: false, demoMode: true }

  const supabase = await createClient()
  const [productQuery, categoriesQuery] = await Promise.all([
    supabase.from('products').select(productFields).eq('status', 'active').order('created_at', { ascending: false }),
    supabase.from('categories').select('id,name,slug').eq('is_active', true).order('position', { ascending: true }),
  ])
  let productData = productQuery.data as CatalogProductRecord[] | null
  let productsError = productQuery.error
  const { data: categories, error: categoriesError } = categoriesQuery

  if (productsError?.code === '42703') {
    const legacyProducts = await supabase.from('products').select(legacyProductFields).eq('status', 'active').order('created_at', { ascending: false })
    productData = legacyProducts.data
    productsError = legacyProducts.error
  }
  const products = (productData ?? []).map((product) => ({ ...product, reserved_count: product.reserved_count ?? 0 }))

  if (productsError || categoriesError) {
    console.error('[catalog] Public catalog query failed:', productsError?.code ?? categoriesError?.code ?? 'unknown')
    return { products: [] as CatalogProduct[], categories: [] as CatalogCategory[], error: true }
  }

  const sellerIds = [...new Set((products ?? []).map((product) => product.seller_id))]
  const [{ data: sellers, error: sellersError }] = sellerIds.length
    ? await Promise.all([supabase.rpc('get_public_seller_profiles', { p_seller_ids: sellerIds })])
    : [{ data: [], error: null }]

  if (sellersError) {
    console.error('[catalog] Public seller query failed:', sellersError.code ?? 'unknown')
  }

  const categoryList = (categories ?? []) as CatalogCategory[]
  const categoryById = new Map(categoryList.map((category) => [category.id, category]))
  const sellerById = new Map(((sellers ?? []) as PublicSeller[]).map((seller) => [seller.id, seller]))

  return {
    products: (products ?? [])
      .filter((product) => sellerById.has(product.seller_id) && categoryById.has(product.category_id))
      .map((product) => ({
        ...product,
        price: String(product.price),
        category: categoryById.get(product.category_id) ?? null,
        seller: sellerById.get(product.seller_id) ?? null,
      })) as CatalogProduct[],
    categories: categoryList,
    error: false,
  }
}

export async function getPublicProduct(slug: string) {
  if (marketplaceDemoEnabled()) return getDemoProductBySlug(slug)

  const supabase = await createClient()
  const productQuery = await supabase
    .from('products')
    .select(productFields)
    .eq('slug', slug)
    .eq('status', 'active')
    .maybeSingle()
  let product = productQuery.data as CatalogProductRecord | null
  let error = productQuery.error

  if (error?.code === '42703') {
    const legacyProduct = await supabase.from('products').select(legacyProductFields).eq('slug', slug).eq('status', 'active').maybeSingle()
    product = legacyProduct.data
    error = legacyProduct.error
  }

  if (error) {
    console.error('[catalog] Product query failed:', error.code ?? 'unknown')
    return null
  }
  if (!product) return null
  product = { ...product, reserved_count: product.reserved_count ?? 0 }

  const [{ data: category }, { data: sellers }] = await Promise.all([
    supabase.from('categories').select('id,name,slug').eq('id', product.category_id).eq('is_active', true).maybeSingle(),
    supabase.rpc('get_public_seller_profiles', { p_seller_ids: [product.seller_id] }),
  ])

  const seller = ((sellers ?? []) as PublicSeller[]).find((item) => item.id === product.seller_id) ?? null
  if (!category || !seller) return null

  return {
    ...product,
    price: String(product.price),
    category: category as CatalogCategory,
    seller,
  } as CatalogProduct
}
