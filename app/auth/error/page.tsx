import Link from 'next/link'

export const metadata = { title: 'Sign-in link unavailable | MarketPlace' }

export default function AuthErrorPage() {
  return <main className="auth-shell"><section className="auth-card" aria-labelledby="auth-error-title">
    <a className="wordmark auth-wordmark" href="/" aria-label="MarketPlace home"><span className="wordmark__mark">m.</span><span>marketplace</span></a>
    <p className="eyebrow"><span className="eyebrow-dot" /> LINK EXPIRED OR INVALID</p>
    <h1 id="auth-error-title">That link didn&apos;t work.</h1>
    <p className="auth-description">Request a fresh link and make sure you open the newest message from your inbox.</p>
    <Link className="button button--dark auth-submit" href="/auth/forgot-password">Request a new link</Link>
    <Link className="auth-back" href="/">Return to the storefront <span aria-hidden="true">→</span></Link>
  </section></main>
}
