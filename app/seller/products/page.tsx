import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SellerProductList } from '@/components/seller/seller-product-list'
import { SignOutForm } from '@/components/auth/sign-out-form'

export const metadata = { title: 'Product inventory | MarketPlace' }

export default async function SellerProductsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const [{ data: profile }, { data: seller }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase.from('seller_profiles').select('status').eq('id', user.id).maybeSingle(),
  ])
  if (profile?.role !== 'seller' || seller?.status !== 'approved') redirect('/account')

  const { data: products, error, count } = await supabase
    .from('products')
    .select('id,name,slug,price,currency,inventory_count,status,created_at', { count: 'exact' })
    .eq('seller_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100)

  return <main className="account-shell seller-dashboard-shell">
    <header className="account-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><div className="seller-header-actions"><Link className="text-link" href="/seller/dashboard">Dashboard</Link><SignOutForm /></div></header>
    <section className="account-intro"><p className="eyebrow"><span className="eyebrow-dot" /> SELLER WORKSPACE</p><h1>Product inventory.</h1><p className="auth-description">Manage the details shoppers see and keep available quantities current.</p></section>
    {error ? <p className="auth-message auth-message--error" role="alert">We couldn&apos;t load your inventory. Refresh the page to try again.</p> : <SellerProductList products={(products ?? []).map((product) => ({ ...product, price: Number(product.price) }))} totalProducts={count ?? 0} />}
  </main>
}
