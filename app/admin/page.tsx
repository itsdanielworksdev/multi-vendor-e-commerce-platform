import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { AdminConsole } from '@/components/auth/admin-console'
import { SignOutForm } from '@/components/auth/sign-out-form'

export const metadata = { title: 'Admin console | MarketPlace' }

export default async function AdminPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (profile?.role !== 'admin') redirect('/account')

  const [{ data: profiles, error: profilesError }, { data: sellers, error: sellersError }] = await Promise.all([
    supabase.from('profiles').select('id, display_name, role, created_at').order('created_at', { ascending: false }).limit(100),
    supabase.from('seller_profiles').select('id, store_name, biography, status').order('created_at', { ascending: false }).limit(100),
  ])

  return <main className="account-shell">
    <header className="account-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><SignOutForm /></header>
    <section className="account-intro"><p className="eyebrow"><span className="eyebrow-dot" /> ADMINISTRATION</p><h1>Marketplace access.</h1><p className="auth-description">Role and seller-review actions are checked again by Supabase before they are applied.</p></section>
    {profilesError || sellersError ? <p className="auth-message auth-message--error" role="alert">The admin data could not be loaded.</p> : <AdminConsole profiles={profiles ?? []} sellers={sellers ?? []} />}
  </main>
}
