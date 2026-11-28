import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SignOutForm } from '@/components/auth/sign-out-form'
import { SellerDashboard } from '@/components/seller/seller-dashboard'

export const metadata = { title: 'Seller workspace | MarketPlace' }

export default async function SellerDashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const [{ data: profile }, { data: seller }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase.from('seller_profiles').select('store_name, biography, status').eq('id', user.id).maybeSingle(),
  ])
  if (profile?.role !== 'seller' || seller?.status !== 'approved') redirect('/account')

  const [productsResult, activeCountResult, lowStockResult, orderItemsResult] = await Promise.all([
    supabase.from('products').select('id, name, slug, price, currency, inventory_count, status, created_at', { count: 'exact' }).eq('seller_id', user.id).order('created_at', { ascending: false }).limit(6),
    supabase.from('products').select('id', { count: 'exact', head: true }).eq('seller_id', user.id).eq('status', 'active'),
    supabase.from('products').select('id', { count: 'exact', head: true }).eq('seller_id', user.id).eq('status', 'active').lte('inventory_count', 5),
    supabase.from('order_items').select('id', { count: 'exact', head: true }).eq('seller_id', user.id),
  ])

  const dashboardError = productsResult.error || activeCountResult.error || lowStockResult.error || orderItemsResult.error

  return <main className="account-shell seller-dashboard-shell">
    <header className="account-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><div className="seller-header-actions"><Link className="text-link" href="/seller/orders">Orders</Link><Link className="text-link" href="/account">Account</Link><SignOutForm /></div></header>
    <section className="account-intro"><p className="eyebrow"><span className="eyebrow-dot" /> SELLER WORKSPACE</p><h1>{seller.store_name}</h1><p className="auth-description">Your approved maker space, with a live view of your catalog and the work ahead.</p></section>
    {dashboardError ? <p className="auth-message auth-message--error" role="alert">We couldn&apos;t load your seller overview. Refresh the page to try again.</p> : <SellerDashboard
      sellerId={user.id}
      storeName={seller.store_name}
      biography={seller.biography}
      products={productsResult.data ?? []}
      totalProducts={productsResult.count ?? 0}
      activeProducts={activeCountResult.count ?? 0}
      lowStockProducts={lowStockResult.count ?? 0}
      orderItems={orderItemsResult.count ?? 0}
    />}
  </main>
}
