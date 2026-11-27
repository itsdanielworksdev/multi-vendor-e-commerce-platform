import Link from 'next/link'

type SellerProduct = {
  id: string
  name: string
  slug: string
  price: number
  currency: string
  inventory_count: number
  status: 'draft' | 'active' | 'archived'
  created_at: string
}

type SellerDashboardProps = {
  sellerId: string
  storeName: string
  biography: string
  products: SellerProduct[]
  totalProducts: number
  activeProducts: number
  lowStockProducts: number
  orderItems: number
}

function formatPrice(price: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(price))
  } catch {
    return `${currency} ${Number(price).toFixed(2)}`
  }
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(date))
}

export function SellerDashboard({ sellerId, storeName, biography, products, totalProducts, activeProducts, lowStockProducts, orderItems }: SellerDashboardProps) {
  return <div className="seller-dashboard">
    <section className="seller-store-card" aria-labelledby="seller-store-title">
      <div className="seller-store-card__mark" aria-hidden="true">m.</div>
      <div className="seller-store-card__copy">
        <p className="eyebrow">YOUR STORE</p>
        <h2 id="seller-store-title">{storeName}</h2>
        <p>{biography || 'Your maker story will appear here once you add a description.'}</p>
      </div>
      <div className="seller-store-card__actions"><Link className="button button--dark" href="/seller/products/new">Add a product</Link>{activeProducts > 0 ? <Link className="button button--light" href={`/stores/${sellerId}`}>View public store <span aria-hidden="true">↗</span></Link> : <span className="seller-store-card__status">Publish a listing to open your store</span>}</div>
    </section>

    <section className="seller-metrics" aria-label="Store overview">
      <article className="seller-metric"><span>Products</span><strong>{totalProducts}</strong><small>Across your catalog</small></article>
      <article className="seller-metric"><span>Live listings</span><strong>{activeProducts}</strong><small>Visible to shoppers</small></article>
      <article className="seller-metric"><span>Low stock</span><strong>{lowStockProducts}</strong><small>Live items with 5 or fewer</small></article>
      <article className="seller-metric"><span>Order items</span><strong>{orderItems}</strong><small>Items in marketplace orders</small></article>
    </section>

    <section className="seller-products-panel" aria-labelledby="seller-products-title">
      <div className="seller-products-panel__heading">
        <div><p className="eyebrow">CATALOG SNAPSHOT</p><h2 id="seller-products-title">Your products</h2></div>
        <div className="seller-products-panel__actions"><span className="catalog-count">Latest {products.length} of {totalProducts}</span><Link className="text-link" href="/seller/products">Manage inventory <span aria-hidden="true">→</span></Link></div>
      </div>
      {products.length ? <div className="seller-product-list">
        {products.map((product) => <Link className="seller-product-row seller-product-row--link" href={`/seller/products/${product.id}/edit`} key={product.id}>
          <div className="seller-product-row__identity"><span className={`seller-product-swatch seller-product-swatch--${product.status}`} aria-hidden="true" /><div><strong>{product.name}</strong><small>Added {formatDate(product.created_at)}</small></div></div>
          <div className="seller-product-row__details"><span className={`seller-product-status seller-product-status--${product.status}`}>{product.status}</span><span>{product.inventory_count} in stock</span><strong>{formatPrice(product.price, product.currency)}</strong><span className="seller-product-edit">Edit</span></div>
        </Link>)}
      </div> : <div className="seller-products-empty"><span className="seller-products-empty__index">01</span><div><h3>Your first listing is the next step.</h3><p>Your seller access is active. Create a draft, set its price and available stock, then publish when it is ready for shoppers.</p><Link className="text-link" href="/seller/products/new">Create your first product <span aria-hidden="true">→</span></Link></div></div>}
      <p className="seller-dashboard-note">Product editing and inventory are available. Order fulfillment and payouts remain unavailable until checkout and Paystack payments are implemented.</p>
    </section>
  </div>
}
