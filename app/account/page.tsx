import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ProfileForm, SellerApplicationForm } from '@/components/auth/profile-forms'
import { SignOutForm } from '@/components/auth/sign-out-form'

export const metadata = { title: 'Your account | MarketPlace' }

export default async function AccountPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const [{ data: profile, error: profileError }, { data: seller, error: sellerError }] = await Promise.all([
    supabase.from('profiles').select('display_name, phone, role').eq('id', user.id).maybeSingle(),
    supabase.from('seller_profiles').select('store_name, biography, status').eq('id', user.id).maybeSingle(),
  ])

  return <main className="account-shell">
    <header className="account-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><SignOutForm /></header>
    <section className="account-intro"><p className="eyebrow"><span className="eyebrow-dot" /> YOUR MARKETPLACE</p><h1>Your account.</h1><p className="auth-description">Signed in as <strong>{user.email}</strong></p><Link className="text-link" href="/account/orders">View order history <span aria-hidden="true">→</span></Link></section>
    {(profileError || sellerError || !profile) ? <p className="auth-message auth-message--error" role="alert">We couldn&apos;t load your account details. Refresh the page or sign in again.</p> : <>
      <div className="account-grid">
        <section className="account-panel"><p className="eyebrow">PROFILE</p><h2>About you</h2><ProfileForm displayName={profile.display_name} phone={profile.phone} /></section>
        <section className="account-panel"><p className="eyebrow">ACCOUNT ACCESS</p><h2>Your role</h2><p className="role-pill">{profile.role}</p><p className="account-muted">Role changes are controlled by marketplace administrators. Your account starts as a customer.</p>{profile.role === 'seller' && <Link className="text-link" href="/seller/dashboard">Open seller workspace →</Link>}{profile.role === 'admin' && <Link className="text-link" href="/admin">Open admin console →</Link>}</section>
      </div>
      {seller ? <section className="account-panel account-panel--wide"><p className="eyebrow">SELLER APPLICATION</p><h2>{seller.store_name}</h2><p className="role-pill">{seller.status}</p><p className="account-muted">{seller.status === 'pending' ? 'Your application is waiting for an administrator review.' : seller.status === 'approved' ? 'Your seller account is approved.' : 'Your application has been reviewed. Contact marketplace support if you need help.'}</p></section> : profile.role === 'customer' ? <section className="account-panel account-panel--wide"><p className="eyebrow">FOR INDEPENDENT MAKERS</p><h2>Bring your work to the marketplace.</h2><p className="account-muted">Seller applications are reviewed before selling permissions are enabled.</p><SellerApplicationForm /></section> : null}
    </>}
  </main>
}
