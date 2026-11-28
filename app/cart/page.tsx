import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, ShoppingBag } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { CartItemControls } from '@/components/cart/cart-controls'
import { decimalToMinorUnits, formatMoney } from '@/lib/marketplace/money'

export default async function CartPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return <main className="commerce-page"><header className="site-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><Link className="icon-link" href="/auth/login">Sign in</Link></header><section className="commerce-empty"><ShoppingBag size={28} /><p className="eyebrow">Your considered finds</p><h1>Your bag is waiting.</h1><p>Sign in to see your bag and keep the things you love in one place.</p><Link className="button button--dark" href="/auth/login?next=/cart">Sign in to continue <ArrowRight size={16} /></Link></section></main>
  const { data: cart } = await supabase.from('carts').select('id').eq('user_id', user.id).maybeSingle()
  const { data: rawItems } = cart ? await supabase.from('cart_items').select('id,quantity,product_id').eq('cart_id', cart.id).order('created_at') : { data: [] }
  const productIds = [...new Set((rawItems ?? []).map((item) => item.product_id))]
  const { data: products } = productIds.length ? await supabase.from('products').select('id,name,slug,price,currency,image_url,inventory_count,status').in('id', productIds).eq('status', 'active') : { data: [] }
  const productsById = new Map((products ?? []).map((product) => [product.id, { ...product, price: String(product.price) }]))
  const items = (rawItems ?? []).flatMap((item) => {
    const product = productsById.get(item.product_id)
    return product ? [{ ...item, product }] : []
  })
  const totalsByCurrency = items.reduce<Record<string, bigint>>((totals, item) => {
    totals[item.product.currency] = (totals[item.product.currency] ?? BigInt(0))
      + decimalToMinorUnits(item.product.price) * BigInt(item.quantity)
    return totals
  }, {})
  const currencies = Object.entries(totalsByCurrency)
  const hasMixedCurrencies = currencies.length > 1
  const itemCount = items.reduce((total, item) => total + item.quantity, 0)
  return <main className="commerce-page"><header className="site-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><Link className="icon-link" href="/">Continue browsing</Link></header><div className="commerce-content"><Link className="product-back" href="/"><ArrowLeft size={15} /> Back to the collection</Link><div className="commerce-title"><div><p className="eyebrow">Thoughtful finds, right this way</p><h1>Your <em>bag.</em></h1></div><span>{itemCount} {itemCount === 1 ? 'item' : 'items'}</span></div>{items.length ? <div className="cart-layout"><section className="cart-list" aria-label="Items in your bag">{items.map((item) => <article className="cart-item" key={item.id}><Link className="cart-item__image" href={`/products/${encodeURIComponent(item.product.slug)}`}><Image src={item.product.image_url || '/placeholder.svg'} alt={item.product.name} fill sizes="(max-width: 680px) 34vw, 150px" /></Link><div className="cart-item__details"><Link className="cart-item__name" href={`/products/${encodeURIComponent(item.product.slug)}`}>{item.product.name}</Link><p>{formatMoney(item.product.price, item.product.currency)} each</p><CartItemControls itemId={item.id} quantity={item.quantity} inventory={Math.min(item.product.inventory_count, 100)} /></div><strong className="cart-item__total">{formatMoney(decimalToMinorUnits(item.product.price) * BigInt(item.quantity), item.product.currency)}</strong></article>)}</section><aside className="order-summary"><p className="eyebrow">A little total</p><h2>Order summary</h2>{currencies.map(([currency, amount]) => <div key={currency}><span>{currencies.length > 1 ? `${currency} subtotal` : 'Subtotal'}</span><strong>{formatMoney(amount, currency)}</strong></div>)}<div><span>Shipping</span><span>Calculated next</span></div><p className="summary-note">{hasMixedCurrencies ? 'Your bag has more than one currency. Remove items until only one currency remains before continuing.' : 'Shipping and taxes will be confirmed before payment. Currency is preserved on every item and order snapshot.'}</p>{hasMixedCurrencies ? <button className="button button--dark" type="button" disabled aria-disabled="true">Mixed-currency bag cannot check out</button> : <Link className="button button--dark" href="/checkout">Continue to checkout <ArrowRight size={16} /></Link>}</aside></div> : <section className="commerce-empty commerce-empty--inline"><ShoppingBag size={28} /><h2>Your bag is taking a little breather.</h2><p>Find something made with care, then it will be right here.</p><Link className="button button--dark" href="/">Explore the collection <ArrowRight size={16} /></Link></section>}</div><footer className="site-footer"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><span>Independent things, thoughtfully found.</span><small>© 2026 MarketPlace.</small></footer></main>
}
