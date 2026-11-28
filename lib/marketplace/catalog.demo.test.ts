import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoCategories, demoProducts } from './demo-fixtures'

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient }))

import { getPublicCatalog, getPublicProduct } from './catalog'

afterEach(() => {
  vi.unstubAllEnvs()
  createClient.mockReset()
})

describe('demo catalog data isolation', () => {
  it('serves only static demo fixtures without creating a Supabase client when explicitly enabled', async () => {
    vi.stubEnv('MARKETPLACE_DEMO_MODE', 'true')
    vi.stubEnv('NODE_ENV', 'test')
    vi.stubEnv('VERCEL_ENV', '')

    const catalog = await getPublicCatalog()
    const product = await getPublicProduct(demoProducts[0].slug)

    expect(catalog).toMatchObject({ products: demoProducts, categories: demoCategories, error: false, demoMode: true })
    expect(product).toEqual(demoProducts[0])
    expect(createClient).not.toHaveBeenCalled()
  })

  it('never serves demo products in production and falls through to the real catalog path', async () => {
    vi.stubEnv('MARKETPLACE_DEMO_MODE', 'true')
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VERCEL_ENV', 'production')
    createClient.mockResolvedValue({
      from: () => ({
        select: () => ({
          eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        }),
      }),
    })

    expect(await getPublicProduct(demoProducts[0].slug)).toBeNull()
    expect(createClient).toHaveBeenCalledOnce()
  })

  it('retains the real Supabase catalog path when demo mode is disabled', async () => {
    vi.stubEnv('MARKETPLACE_DEMO_MODE', 'false')
    vi.stubEnv('NODE_ENV', 'test')
    vi.stubEnv('VERCEL_ENV', '')
    createClient.mockResolvedValue({
      from: () => ({
        select: () => ({
          eq: () => ({ order: async () => ({ data: [], error: null }) }),
        }),
      }),
    })

    const catalog = await getPublicCatalog()

    expect(catalog).toMatchObject({ products: [], categories: [], error: false })
    expect(catalog).not.toHaveProperty('demoMode', true)
    expect(createClient).toHaveBeenCalledOnce()
  })
})
