import Link from 'next/link'

export const metadata = { title: 'Check your email | MarketPlace' }

export default function SignUpSuccessPage() {
  return <main className="auth-shell"><section className="auth-card" aria-labelledby="success-title">
    <a className="wordmark auth-wordmark" href="/" aria-label="MarketPlace home"><span className="wordmark__mark">m.</span><span>marketplace</span></a>
    <p className="eyebrow"><span className="eyebrow-dot" /> ONE QUICK CHECK</p>
    <h1 id="success-title">Check your inbox.</h1>
    <p className="auth-description">If your address can receive confirmation mail, you&apos;ll find a secure link there. Confirm your email before signing in.</p>
    <Link className="button button--dark auth-submit" href="/auth/login">Continue to sign in</Link>
    <Link className="auth-back" href="/">Return to the storefront <span aria-hidden="true">→</span></Link>
  </section></main>
}
