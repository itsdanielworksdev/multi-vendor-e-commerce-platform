import Image from 'next/image'
import Link from 'next/link'
import { formatMoney } from '@/lib/marketplace/money'

type StoreProfile = { id: string; store_name: string; biography: string }
type StoreProduct = {
  id: string
  name: string
  slug: string
  description: string
price: string
  currency: string
  inventory_count: number
  reserved_count?: number
  image_url: string | null
}

export function SellerStoreError() {
  return <main className="seller-public-page">
    <header className="account-header seller-public-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><Link className="text-link" href="/">Discover all makers</Link></header>
    <section className="seller-public-intro" role="alert" aria-labelledby="seller-error-title">
      <p className="eyebrow"><span className="eyebrow-dot" /> TEMPORARILY UNAVAILABLE</p>
      <h1 id="seller-error-title">We couldn&apos;t load this store.</h1>
      <p className="seller-public-story">Please try again in a little while.</p>
      <Link className="text-link" href="/">Return to the marketplace</Link>
    </section>
  </main>
}

export function SellerStorefront({ seller, products, productCount, currentPage, pageCount, unavailable, demoMode = false }: {
  seller: StoreProfile
  products: StoreProduct[]
  productCount: number
  currentPage: number
  pageCount: number
  unavailable: boolean
  demoMode?: boolean
}) {
  return <main className="seller-public-page">
    <header className="account-header seller-public-header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><Link className="text-link" href="/">Discover all makers</Link></header>
    <section className="seller-public-intro" aria-labelledby="seller-public-title">
      <p className="eyebrow"><span className="eyebrow-dot" /> {demoMode ? 'DEMO STOREFRONT · FICTIONAL MAKER' : 'INDEPENDENT MAKER'}</p>
      <h1 id="seller-public-title">{seller.store_name}</h1>
      <p className="seller-public-story">{seller.biography || 'Thoughtful things, made with care.'}</p>
      <span className="seller-public-count">{unavailable ? 'Collection temporarily unavailable' : `${productCount} ${productCount === 1 ? 'find' : 'finds'} in the collection`}</span>
    </section>
    <section className="seller-public-catalog" aria-label={`${seller.store_name} products`}>
      {unavailable ? <div className="catalog-state" role="alert"><h2>This collection is having a moment.</h2><p>Please refresh in a little while.</p></div> : products.length ? <div className="seller-public-grid">
        {products.map((product) => <article className="seller-public-product" key={product.id}>
          <Link className="seller-public-product__image" href={`/products/${encodeURIComponent(product.slug)}`} aria-label={`View ${product.name}`}><Image src={product.image_url || '/placeholder.svg'} alt={product.name} fill sizes="(max-width: 680px) 45vw, 30vw" />{demoMode && <span className="seller-demo-badge">DEMO</span>}</Link>
          <div className="seller-public-product__details"><div><Link href={`/products/${encodeURIComponent(product.slug)}`}>{product.name}</Link><p>{product.description || 'A thoughtful find from an independent maker.'}</p>{demoMode && <small className="product-stock-label">DEMO stock · {product.inventory_count - (product.reserved_count ?? 0) > 0 ? `${product.inventory_count - (product.reserved_count ?? 0)} available` : 'out of stock'}</small>}</div><strong>{formatMoney(product.price, product.currency)}</strong></div>
        </article>)}
      </div> : <div className="catalog-state"><h2>The next good thing is on its way.</h2><p>This maker is preparing their first collection.</p></div>}
      {!unavailable && pageCount > 1 && <nav className="pagination" aria-label="Store product pages">
        {currentPage > 1 ? <Link href={`/stores/${seller.id}?page=${currentPage - 1}`}>Previous</Link> : <button type="button" disabled>Previous</button>}
        <span>Page {currentPage} of {pageCount}</span>
        {currentPage < pageCount ? <Link href={`/stores/${seller.id}?page=${currentPage + 1}`}>Next</Link> : <button type="button" disabled>Next</button>}
      </nav>}
    </section>
    <footer className="seller-public-footer"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><span>Thoughtful finds, made to stay.</span></footer>
  </main>
}
