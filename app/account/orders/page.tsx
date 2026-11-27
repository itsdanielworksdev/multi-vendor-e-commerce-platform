import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { OrderHistory } from '@/components/auth/order-history'
import { SignOutForm } from '@/components/auth/sign-out-form'

export const metadata = { title: 'Order history | MarketPlace' }

export default async function OrderHistoryPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login?next=/account/orders')

  const { data: orders, error: ordersError } = await supabase
    .from('orders')
    .select('id,status,currency,subtotal,shipping_total,total,created_at')
    .eq('buyer_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50)

  const orderIds = (orders ?? []).map((order) => order.id)
  const { data: items, error: itemsError } = orderIds.length
    ? await supabase.from('order_items').select('id,order_id,product_name,quantity,unit_price').in('order_id', orderIds).order('created_at', { ascending: true })
    : { data: [], error: null }
  const { data: paymentAttempts } = orderIds.length
    ? await supabase.from('payment_attempts').select('order_id,status,created_at').in('order_id', orderIds)
    : { data: [] }

  return <main className="account-shell">
    <header className="account-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><div className="seller-header-actions"><Link className="text-link" href="/account">Account</Link><SignOutForm /></div></header>
    <section className="account-intro"><p className="eyebrow"><span className="eyebrow-dot" /> YOUR MARKETPLACE</p><h1>Order history.</h1><p className="auth-description">A record of your marketplace purchases and order totals.</p></section>
    {ordersError || itemsError ? <p className="auth-message auth-message--error" role="alert">We couldn&apos;t load your order history. Refresh the page to try again.</p> : <OrderHistory orders={(orders ?? []).map((order) => ({ ...order, subtotal: Number(order.subtotal), shipping_total: Number(order.shipping_total), total: Number(order.total) }))} items={(items ?? []).map((item) => ({ ...item, unit_price: Number(item.unit_price) }))} payments={paymentAttempts ?? []} />}
  </main>
}
