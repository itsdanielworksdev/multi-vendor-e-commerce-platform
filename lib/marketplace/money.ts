const DECIMAL_AMOUNT = /^(?:0|[1-9]\d*)(?:\.(\d{1,2}))?$/
const MINOR_UNIT = BigInt(100)

export function decimalToMinorUnits(amount: string | number): bigint {
  const normalized = String(amount).trim()
  const match = normalized.match(DECIMAL_AMOUNT)
  if (!match) throw new Error('Amount must be a non-negative decimal with at most two fractional digits.')
  const whole = normalized.split('.')[0]
  const fraction = (match[1] ?? '').padEnd(2, '0')
  return BigInt(whole) * MINOR_UNIT + BigInt(fraction || '0')
}

export function minorUnitsToDecimal(amount: bigint): string {
  if (amount < BigInt(0)) throw new Error('Amount cannot be negative.')
  const whole = amount / MINOR_UNIT
  const fraction = String(amount % MINOR_UNIT).padStart(2, '0')
  return `${whole}.${fraction}`
}

export function formatMoney(amount: string | number | bigint, currency: string): string {
  const minor = typeof amount === 'bigint' ? amount : decimalToMinorUnits(amount)
  if (minor < BigInt(0)) throw new Error('Amount cannot be negative.')
  const whole = minor / MINOR_UNIT
  const fraction = String(minor % MINOR_UNIT).padStart(2, '0')
  const locale = undefined
  const wholeParts = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).formatToParts(whole)
  const decimalSeparator = new Intl.NumberFormat(locale, { minimumFractionDigits: 1 })
    .formatToParts(1.1)
    .find((part) => part.type === 'decimal')?.value ?? '.'
  return `${wholeParts.map((part) => part.value).join('')}${decimalSeparator}${fraction}`
}

export function compareDecimalAmounts(left: string, right: string): number {
  const a = decimalToMinorUnits(left)
  const b = decimalToMinorUnits(right)
  return a < b ? -1 : a > b ? 1 : 0
}

export function calculateCartTotals(items: Array<{ currency: string; price: string; quantity: number }>) {
  const currencies = new Set(items.map((item) => item.currency))
  if (currencies.size > 1) throw new Error('A cart cannot contain more than one currency.')

  return items.reduce((subtotal, item) => {
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
      throw new Error('Cart quantities must be positive whole numbers no greater than 100.')
    }
    return subtotal + decimalToMinorUnits(item.price) * BigInt(item.quantity)
  }, BigInt(0))
}
