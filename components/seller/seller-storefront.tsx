import Image from 'next/image'
import Link from 'next/link'

type StoreProfile = { id: string; store_name: string; biography: string }
type StoreProduct = {
  id: string
  name: string
  slug: string
  description: string
  price: number
  currency: string
  inventory_count: number
  image_url: string | null
}

function formatPrice(price: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(price))
  } catch {
    return `${currency} ${Number(price).toFixed(2)}`
  }
}

export function SellerStorefront({ seller, products, unavailable }: { seller: StoreProfile; products: StoreProduct[]; unavailable: boolean }) {
  return <main className="seller-public-page">
    <header className="account-header seller-public-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><Link className="text-link" href="/">Discover all makers</Link></header>
    <section className="seller-public-intro" aria-labelledby="seller-public-title">
      <p className="eyebrow"><span className="eyebrow-dot" /> INDEPENDENT MAKER</p>
      <h1 id="seller-public-title">{seller.store_name}</h1>
      <p className="seller-public-story">{seller.biography || 'Thoughtful things, made with care.'}</p>
      <span className="seller-public-count">{products.length} {products.length === 1 ? 'find' : 'finds'} in the collection</span>
    </section>
    <section className="seller-public-catalog" aria-label={`${seller.store_name} products`}>
      {unavailable ? <div className="catalog-state" role="alert"><h2>This collection is having a moment.</h2><p>Please refresh in a little while.</p></div> : products.length ? <div className="seller-public-grid">
        {products.map((product) => <article className="seller-public-product" key={product.id}>
          <Link className="seller-public-product__image" href={`/products/${encodeURIComponent(product.slug)}`} aria-label={`View ${product.name}`}><Image src={product.image_url || '/placeholder.svg'} alt={product.name} fill sizes="(max-width: 680px) 45vw, 30vw" /></Link>
          <div className="seller-public-product__details"><div><Link href={`/products/${encodeURIComponent(product.slug)}`}>{product.name}</Link><p>{product.description || 'A thoughtful find from an independent maker.'}</p></div><strong>{formatPrice(product.price, product.currency)}</strong></div>
        </article>)}
      </div> : <div className="catalog-state"><h2>The next good thing is on its way.</h2><p>This maker is preparing their first collection.</p></div>}
    </section>
    <footer className="seller-public-footer"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><span>Thoughtful finds, made to stay.</span></footer>
  </main>
}
