'use client'

import Link from 'next/link'
import { useActionState } from 'react'

export type AuthActionState = { kind?: 'error' | 'success'; message?: string }
type AuthAction = (state: AuthActionState, formData: FormData) => Promise<AuthActionState>
type AuthFormKind = 'login' | 'sign-up' | 'forgot-password' | 'reset-password'

const formCopy: Record<AuthFormKind, { title: string; description: string; submit: string }> = {
  login: { title: 'Welcome back', description: 'Sign in to your MarketPlace account.', submit: 'Sign in' },
  'sign-up': { title: 'Join the marketplace', description: 'Create a customer account. Seller access is reviewed separately.', submit: 'Create account' },
  'forgot-password': { title: 'Reset your password', description: 'We’ll send a secure password reset link if an account matches your email.', submit: 'Send reset link' },
  'reset-password': { title: 'Choose a new password', description: 'Use at least 8 characters for your new password.', submit: 'Update password' },
}

export function AuthForm({ kind, action, next }: { kind: AuthFormKind; action: AuthAction; next?: string }) {
  const [state, formAction, pending] = useActionState(action, {})
  const copy = formCopy[kind]

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="auth-title">
        <a className="wordmark auth-wordmark" href="/" aria-label="MarketPlace home"><span className="wordmark__mark">m.</span><span>marketplace</span></a>
        <p className="eyebrow"><span className="eyebrow-dot" /> GOOD THINGS, MADE BY GOOD PEOPLE</p>
        <h1 id="auth-title">{copy.title}</h1>
        <p className="auth-description">{copy.description}</p>
        <form action={formAction} className="auth-form">
          {kind === 'login' && <input type="hidden" name="next" value={next ?? '/account'} />}
          {kind === 'sign-up' && <label className="auth-field">Your name<input name="display_name" type="text" autoComplete="name" maxLength={120} required /></label>}
          {kind !== 'reset-password' && <label className="auth-field">Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>}
          {(kind === 'login' || kind === 'sign-up' || kind === 'reset-password') && (
            <label className="auth-field">{kind === 'login' ? 'Password' : 'New password'}<input name="password" type="password" autoComplete={kind === 'login' ? 'current-password' : 'new-password'} minLength={kind === 'login' ? 1 : 8} maxLength={128} required /></label>
          )}
          {(kind === 'sign-up' || kind === 'reset-password') && (
            <label className="auth-field">Confirm password<input name="password_confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
          )}
          {state.message && <p className={`auth-message auth-message--${state.kind ?? 'error'}`} role="status" aria-live="polite">{state.message}</p>}
          <button className="button button--dark auth-submit" type="submit" disabled={pending}>
            {pending ? 'Please wait…' : copy.submit}
          </button>
        </form>
        <nav className="auth-links" aria-label="Account links">
          {kind === 'login' && <><Link href="/auth/forgot-password">Forgot password?</Link><span>New here? <Link href="/auth/sign-up">Create an account</Link></span></>}
          {kind === 'sign-up' && <span>Already have an account? <Link href="/auth/login">Sign in</Link></span>}
          {kind === 'forgot-password' && <Link href="/auth/login">Back to sign in</Link>}
          {kind === 'reset-password' && <Link href="/auth/login">Back to sign in</Link>}
        </nav>
        <Link className="auth-back" href="/">Return to the storefront <span aria-hidden="true">→</span></Link>
      </section>
    </main>
  )
}
