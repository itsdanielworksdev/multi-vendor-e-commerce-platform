import { describe, expect, it } from 'vitest'
import { authCallbackUrl } from './auth-callback-url'

describe('authCallbackUrl', () => {
  it('uses the configured development callback when explicitly set', () => {
    expect(authCallbackUrl({ NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL: 'http://localhost:3000/auth/callback' }))
      .toBe('http://localhost:3000/auth/callback')
  })

  it('uses the project production domain for production confirmation links', () => {
    expect(authCallbackUrl({
      VERCEL_ENV: 'production',
      VERCEL_URL: 'marketplace-deployment.vercel.app',
      VERCEL_PROJECT_PRODUCTION_URL: 'marketplace.example.com',
    })).toBe('https://marketplace.example.com/auth/callback')
  })

  it('uses the current deployment domain for previews and localhost otherwise', () => {
    expect(authCallbackUrl({ VERCEL_ENV: 'preview', VERCEL_URL: 'marketplace-preview.vercel.app' }))
      .toBe('https://marketplace-preview.vercel.app/auth/callback')
    expect(authCallbackUrl({})).toBe('http://localhost:3000/auth/callback')
  })
})
