'use client'

import { useActionState } from 'react'
import { applyForSellerAction, updateProfileAction } from '@/app/actions/marketplace'
import type { AuthActionState } from '@/components/auth/auth-form'

const initialState: AuthActionState = {}

export function ProfileForm({ displayName, phone }: { displayName: string; phone: string | null }) {
  const [state, formAction, pending] = useActionState(updateProfileAction, initialState)
  return (
    <form action={formAction} className="account-form">
      <label className="auth-field">Display name<input name="display_name" defaultValue={displayName} maxLength={120} required /></label>
      <label className="auth-field">Phone (optional)<input name="phone" type="tel" defaultValue={phone ?? ''} maxLength={32} autoComplete="tel" /></label>
      {state.message && <p className={`auth-message auth-message--${state.kind}`} role="status">{state.message}</p>}
      <button className="button button--dark" disabled={pending}>{pending ? 'Saving…' : 'Save profile'}</button>
    </form>
  )
}

export function SellerApplicationForm() {
  const [state, formAction, pending] = useActionState(applyForSellerAction, initialState)
  return (
    <form action={formAction} className="account-form">
      <label className="auth-field">Shop name<input name="store_name" minLength={2} maxLength={120} required /></label>
      <label className="auth-field">A little about your work<textarea name="biography" maxLength={2000} rows={4} /></label>
      {state.message && <p className={`auth-message auth-message--${state.kind}`} role="status">{state.message}</p>}
      <button className="button button--dark" disabled={pending}>{pending ? 'Submitting…' : 'Apply to sell'}</button>
    </form>
  )
}
