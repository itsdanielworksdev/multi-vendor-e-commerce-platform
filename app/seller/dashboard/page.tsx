import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SignOutForm } from '@/components/auth/sign-out-form'

export const metadata = { title: 'Seller workspace | MarketPlace' }

export default async function SellerDashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (profile?.role !== 'seller') redirect('/account')
  const { data: seller } = await supabase.from('seller_profiles').select('store_name, status').eq('id', user.id).maybeSingle()
  if (seller?.status !== 'approved') redirect('/account')

  return <main className="account-shell">
    <header className="account-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><SignOutForm /></header>
    <section className="account-intro"><p className="eyebrow"><span className="eyebrow-dot" /> SELLER WORKSPACE</p><h1>{seller.store_name}</h1><p className="auth-description">Your seller identity is approved. Product management and fulfillment are reserved for the next marketplace stage.</p></section>
    <section className="account-panel"><p className="eyebrow">ACCESS VERIFIED</p><h2>Seller permissions are active.</h2><p className="account-muted">Products are scoped to your seller profile by database policies. Checkout and inventory workflows are not enabled yet.</p><Link className="text-link" href="/account">Back to account →</Link></section>
  </main>
}
