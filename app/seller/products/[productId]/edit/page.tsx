import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SellerProductForm } from '@/components/seller/seller-product-form'
import { SignOutForm } from '@/components/auth/sign-out-form'

export const metadata = { title: 'Edit a product | MarketPlace' }

export default async function EditSellerProductPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params
  if (!/^[0-9a-f-]{36}$/i.test(productId)) notFound()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const [{ data: profile }, { data: seller }, { data: product }, { data: categories, error: categoriesError }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase.from('seller_profiles').select('status').eq('id', user.id).maybeSingle(),
    supabase.from('products').select('id,name,description,price,currency,inventory_count,category_id,status').eq('id', productId).eq('seller_id', user.id).maybeSingle(),
    supabase.from('categories').select('id,name').eq('is_active', true).order('position', { ascending: true }),
  ])
  if (profile?.role !== 'seller' || seller?.status !== 'approved') redirect('/account')
  if (!product) notFound()

  return <main className="account-shell">
    <header className="account-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><div className="seller-header-actions"><Link className="text-link" href="/seller/products">Inventory</Link><SignOutForm /></div></header>
    <section className="account-intro"><p className="eyebrow"><span className="eyebrow-dot" /> SELLER WORKSPACE</p><h1>Edit listing.</h1><p className="auth-description">Update the details, stock, or visibility for this product.</p></section>
    <section className="account-panel product-editor-panel" aria-labelledby="product-editor-title"><p className="eyebrow">LISTING DETAILS</p><h2 id="product-editor-title">{product.name}</h2>
      {categoriesError ? <p className="auth-message auth-message--error" role="alert">We couldn&apos;t load product categories. Please refresh and try again.</p> : <SellerProductForm categories={categories ?? []} product={{ ...product, price: String(product.price) }} />}
    </section>
  </main>
}
