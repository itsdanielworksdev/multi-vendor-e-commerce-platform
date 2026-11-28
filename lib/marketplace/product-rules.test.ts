import { describe, expect, it } from 'vitest'
import { createMarketplaceSlug, sellerProductSchema } from './product-rules'

const validProduct = {
  name: '  Linen Table Runner  ',
  categoryId: '3d594650-3436-4d13-9c6e-4e70de9a0e75',
  description: 'Woven by hand.',
  price: '42.50',
  inventoryCount: '12',
}

describe('seller product rules', () => {
  it('trims listing text and accepts a valid two-decimal price and stock count', () => {
    expect(sellerProductSchema.parse(validProduct)).toMatchObject({
      name: 'Linen Table Runner',
      description: 'Woven by hand.',
      price: '42.50',
      inventoryCount: 12,
    })
  })

  it.each(['1.234', '-1', '1e3', '10,00', '10000000000'])('rejects unsafe or ambiguous price input %s', (price) => {
    expect(sellerProductSchema.safeParse({ ...validProduct, price }).success).toBe(false)
  })

  it.each(['-1', '1.5', '1e2', '2147483648'])('rejects invalid or out-of-range inventory %s', (inventoryCount) => {
    expect(sellerProductSchema.safeParse({ ...validProduct, inventoryCount }).success).toBe(false)
  })

  it('creates URL-safe unique slugs for accented and non-Latin names', () => {
    expect(createMarketplaceSlug('Café & Co. — Table', 'AB12')).toBe('cafe-co-table-ab12')
    expect(createMarketplaceSlug('陶器', 'cd34', 'product')).toBe('product-cd34')
  })
})
