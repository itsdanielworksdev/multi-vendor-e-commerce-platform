import Link from 'next/link'
import { redirect } from 'next/navigation'
import { SellerOrderQueue } from '@/components/seller/seller-order-queue'
import { SignOutForm } from '@/components/auth/sign-out-form'
import { createClient } from '@/lib/supabase/server'

export const metadata = { title: 'Seller orders | MarketPlace' }

type SellerOrderItem = {
  order_id: string
  order_created_at: string
  order_status: string
  shipping_name: string
  shipping_address: Record<string, string | null>
  order_item_id: string
  product_name: string
  quantity: number
  unit_price: string
  currency: string
  fulfillment_status: 'unfulfilled' | 'processing' | 'shipped' | 'delivered'
  tracking_carrier: string | null
  tracking_number: string | null
  shipped_at: string | null
  delivered_at: string | null
}

export default async function SellerOrdersPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login?next=/seller/orders')

  const [{ data: profile }, { data: seller }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase.from('seller_profiles').select('status').eq('id', user.id).maybeSingle(),
  ])
  if (profile?.role !== 'seller' || seller?.status !== 'approved') redirect('/account')

  const { data, error } = await supabase.rpc('get_seller_demo_order_items')
  const items = (data ?? []) as unknown as SellerOrderItem[]

  return <main className="account-shell seller-dashboard-shell">
    <header className="account-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><div className="seller-header-actions"><Link className="text-link" href="/seller/dashboard">Dashboard</Link><SignOutForm /></div></header>
    <section className="account-intro"><p className="eyebrow"><span className="eyebrow-dot" /> SELLER WORKSPACE</p><h1>Order fulfillment.</h1><p className="auth-description">Update each demo order item as it moves from processing to delivery. Payment remains paused.</p></section>
    <SellerOrderQueue items={items} error={Boolean(error)} />
  </main>
}
