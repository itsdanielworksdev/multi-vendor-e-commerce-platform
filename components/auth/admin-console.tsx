'use client'

import { useActionState } from 'react'
import { reviewSellerApplicationAction, setMarketplaceRoleAction } from '@/app/actions/marketplace'

type Profile = { id: string; display_name: string; role: 'customer' | 'seller' | 'admin'; created_at: string }
type Seller = { id: string; store_name: string; biography: string; status: 'pending' | 'approved' | 'rejected' | 'suspended' }

function RoleEditor({ profile }: { profile: Profile }) {
  const [state, formAction, pending] = useActionState(setMarketplaceRoleAction, {})
  return (
    <form action={formAction} className="admin-role-form">
      <input type="hidden" name="user_id" value={profile.id} />
      <label className="sr-only" htmlFor={`role-${profile.id}`}>Role for {profile.display_name || profile.id}</label>
      <select id={`role-${profile.id}`} name="role" defaultValue={profile.role}>
        <option value="customer">Customer</option><option value="seller">Seller</option><option value="admin">Admin</option>
      </select>
      <button className="button button--dark" disabled={pending}>{pending ? 'Saving…' : 'Set role'}</button>
      {state.message && <span className={`auth-message auth-message--${state.kind}`} role="status">{state.message}</span>}
    </form>
  )
}

function SellerReview({ seller }: { seller: Seller }) {
  const [state, formAction, pending] = useActionState(reviewSellerApplicationAction, {})
  return (
    <div className="seller-review">
      <div><h3>{seller.store_name}</h3><p>{seller.biography || 'No description supplied.'}</p><small>Account ID: {seller.id}</small></div>
      <div className="seller-review__actions">
        <span className="role-pill">{seller.status}</span>
        {seller.status === 'pending' && <form action={formAction}>
          <input type="hidden" name="seller_id" value={seller.id} />
          <button className="button button--dark" name="decision" value="approve" disabled={pending}>Approve</button>
          <button className="button button--light" name="decision" value="reject" disabled={pending}>Reject</button>
          {state.message && <span className={`auth-message auth-message--${state.kind}`} role="status">{state.message}</span>}
        </form>}
      </div>
    </div>
  )
}

export function AdminConsole({ profiles, sellers }: { profiles: Profile[]; sellers: Seller[] }) {
  return (
    <div className="admin-console">
      <section className="account-panel">
        <p className="eyebrow">REVIEW QUEUE</p><h2>Seller applications</h2>
        {sellers.length ? <div className="seller-review-list">{sellers.map((seller) => <SellerReview key={seller.id} seller={seller} />)}</div> : <p className="account-muted">No seller applications yet.</p>}
      </section>
      <section className="account-panel">
        <p className="eyebrow">ACCESS CONTROL</p><h2>Account roles</h2>
        <p className="account-muted">Only approved seller applications can be assigned seller access. Role changes are verified again by the database.</p>
        <div className="admin-profile-list">{profiles.map((profile) => <article className="admin-profile-row" key={profile.id}>
          <div><strong>{profile.display_name || 'Marketplace member'}</strong><code>{profile.id}</code></div><RoleEditor profile={profile} />
        </article>)}</div>
      </section>
    </div>
  )
}
