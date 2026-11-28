import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { AdminConsole } from '@/components/auth/admin-console'
import { AdminMarketplaceManager } from '@/components/auth/admin-marketplace-manager'
import { SignOutForm } from '@/components/auth/sign-out-form'

export const metadata = { title: 'Admin console | MarketPlace' }

export default async function AdminPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (profile?.role !== 'admin') redirect('/account')

  const [
    { data: profiles, error: profilesError },
    { data: sellers, error: sellersError },
    { data: categories, error: categoriesError },
    { data: products, error: productsError },
    { data: orders, error: ordersError },
  ] = await Promise.all([
    supabase.from('profiles').select('id, display_name, role, created_at').order('created_at', { ascending: false }).limit(100),
    supabase.from('seller_profiles').select('id, store_name, biography, status').order('created_at', { ascending: false }).limit(100),
    supabase.from('categories').select('id,name,slug,description,position,is_active').order('position', { ascending: true }).limit(200),
    supabase.from('products').select('id,seller_id,category_id,name,slug,price,currency,inventory_count,status').order('created_at', { ascending: false }).limit(100),
    supabase.from('orders').select('id,buyer_id,status,currency,total,created_at,is_demo').order('created_at', { ascending: false }).limit(25),
  ])
  const orderIds = (orders ?? []).map((order) => order.id)
  const { data: fulfillmentItems, error: fulfillmentError } = orderIds.length
    ? await supabase.from('order_items').select('id,order_id,product_name,fulfillment_status,tracking_carrier,tracking_number').in('order_id', orderIds)
    : { data: [], error: null }

  const loadError = profilesError || sellersError || categoriesError || productsError || ordersError || fulfillmentError
  const sellerNames = new Map((sellers ?? []).map((seller) => [seller.id, seller.store_name]))
  const categoryNames = new Map((categories ?? []).map((category) => [category.id, category.name]))
  const managedProducts = (products ?? []).map((product) => ({
    ...product,
    price: String(product.price),
    seller_name: sellerNames.get(product.seller_id) ?? 'Marketplace seller',
    category_name: categoryNames.get(product.category_id) ?? 'Uncategorized',
  }))

  return <main className="account-shell">
    <header className="account-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><SignOutForm /></header>
    <section className="account-intro"><p className="eyebrow"><span className="eyebrow-dot" /> ADMINISTRATION</p><h1>Marketplace access.</h1><p className="auth-description">Review seller access, manage catalog visibility and stock, and monitor recent orders.</p></section>
    {loadError ? <p className="auth-message auth-message--error" role="alert">The admin data could not be loaded.</p> : <>
      <AdminConsole profiles={profiles ?? []} sellers={sellers ?? []} />
      <AdminMarketplaceManager categories={categories ?? []} products={managedProducts} orders={(orders ?? []).map((order) => ({ ...order, total: String(order.total) }))} fulfillmentItems={fulfillmentItems ?? []} />
    </>}
  </main>
}
