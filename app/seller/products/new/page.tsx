import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SellerProductForm } from '@/components/seller/seller-product-form'
import { SignOutForm } from '@/components/auth/sign-out-form'

export const metadata = { title: 'Add a product | MarketPlace' }

export default async function NewSellerProductPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const [{ data: profile }, { data: seller }, { data: categories, error: categoriesError }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase.from('seller_profiles').select('status').eq('id', user.id).maybeSingle(),
    supabase.from('categories').select('id,name').eq('is_active', true).order('position', { ascending: true }),
  ])
  if (profile?.role !== 'seller' || seller?.status !== 'approved') redirect('/account')

  return <main className="account-shell">
    <header className="account-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><div className="seller-header-actions"><Link className="text-link" href="/seller/products">Inventory</Link><SignOutForm /></div></header>
    <section className="account-intro"><p className="eyebrow"><span className="eyebrow-dot" /> SELLER WORKSPACE</p><h1>Add a listing.</h1><p className="auth-description">Start with a draft. Add clear details, a considered price, and the available stock.</p></section>
    <section className="account-panel product-editor-panel" aria-labelledby="product-editor-title"><p className="eyebrow">NEW PRODUCT</p><h2 id="product-editor-title">Product details</h2>
      {categoriesError ? <p className="auth-message auth-message--error" role="alert">We couldn&apos;t load product categories. Please refresh and try again.</p> : categories?.length ? <SellerProductForm categories={categories} /> : <p className="account-muted">No active categories are available yet. Ask a marketplace administrator to add one before creating a listing.</p>}
    </section>
  </main>
}
