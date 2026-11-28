import { describe, expect, it } from 'vitest'
import { demoCategories, demoOrderSamples, demoProducts, demoSellers } from './demo-fixtures'
import { isDemoModeEnabled } from './demo-mode'

describe('marketplace demo isolation', () => {
  it('requires an explicit true flag in local development or tests', () => {
    expect(isDemoModeEnabled({ enabled: undefined, nodeEnvironment: 'development', deploymentEnvironment: undefined })).toBe(false)
    expect(isDemoModeEnabled({ enabled: 'false', nodeEnvironment: 'development', deploymentEnvironment: undefined })).toBe(false)
    expect(isDemoModeEnabled({ enabled: 'true', nodeEnvironment: 'development', deploymentEnvironment: undefined })).toBe(true)
    expect(isDemoModeEnabled({ enabled: 'true', nodeEnvironment: 'test', deploymentEnvironment: undefined })).toBe(true)
  })

  it('fails closed in production, including when demo mode is explicitly requested', () => {
    expect(isDemoModeEnabled({ enabled: 'true', nodeEnvironment: 'production', deploymentEnvironment: 'production' })).toBe(false)
    expect(isDemoModeEnabled({ enabled: 'true', nodeEnvironment: 'production', deploymentEnvironment: undefined })).toBe(false)
    expect(isDemoModeEnabled({ enabled: 'true', nodeEnvironment: 'development', deploymentEnvironment: 'production' })).toBe(false)
  })

  it('permits explicit demo mode in Vercel preview, but not an unspecified production build', () => {
    expect(isDemoModeEnabled({ enabled: 'true', nodeEnvironment: 'production', deploymentEnvironment: 'preview' })).toBe(true)
    expect(isDemoModeEnabled({ enabled: 'true', nodeEnvironment: 'production', deploymentEnvironment: undefined })).toBe(false)
  })

  it('keeps all static listing and order examples fictional, labeled, and outside database-shaped user records', () => {
    expect(demoCategories.length).toBeGreaterThanOrEqual(5)
    expect(demoSellers.length).toBeGreaterThanOrEqual(3)
    expect(demoProducts.length).toBeGreaterThanOrEqual(10)
    expect(demoProducts.every((product) => product.id.startsWith('demo-product-'))).toBe(true)
    expect(demoProducts.every((product) => product.currency === 'NGN' && product.price && product.description && product.image_url?.startsWith('/'))).toBe(true)
    expect(demoProducts.some((product) => product.inventory_count === 0)).toBe(true)
    expect(demoProducts.every((product) => product.seller?.id.startsWith('demo-store-'))).toBe(true)
    expect(demoOrderSamples.every((order) => order.id.startsWith('DEMO-') && order.payment.includes('checkout disabled'))).toBe(true)
  })
})
