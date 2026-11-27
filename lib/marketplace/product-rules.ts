import { z } from 'zod'
import { decimalToMinorUnits, minorUnitsToDecimal } from './money'

const pricePattern = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/
const quantityPattern = /^(?:0|[1-9]\d*)$/

export const sellerProductSchema = z.object({
  name: z.string().trim().min(1).max(160),
  categoryId: z.string().uuid(),
  description: z.string().trim().max(10_000),
  price: z.string().trim().regex(pricePattern)
    .refine((value) => pricePattern.test(value) && decimalToMinorUnits(value) <= 999_999_999_999n)
    .transform((value) => minorUnitsToDecimal(decimalToMinorUnits(value))),
  inventoryCount: z.string().trim().regex(quantityPattern).transform(Number).refine((value) => Number.isSafeInteger(value) && value <= 2_147_483_647),
})

export function createMarketplaceSlug(name: string, suffix: string, fallback = 'item') {
  const base = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const safeSuffix = suffix.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12) || 'item'
  return `${base || fallback}-${safeSuffix}`
}
