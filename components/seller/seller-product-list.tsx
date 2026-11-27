import Link from 'next/link'
import { ArchiveProductForm } from '@/components/seller/archive-product-form'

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

function formatPrice(price: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(price))
  } catch {
    return `${currency} ${Number(price).toFixed(2)}`
  }
}

export function SellerProductList({ products, totalProducts }: { products: SellerProduct[]; totalProducts: number }) {
  return <section className="seller-products-panel" aria-labelledby="seller-catalog-title">
    <div className="seller-products-panel__heading">
      <div><p className="eyebrow">INVENTORY</p><h2 id="seller-catalog-title">Your catalog</h2></div>
      <div className="product-editor-form__actions"><span className="catalog-count">{totalProducts} listings</span><Link className="button button--dark" href="/seller/products/new">Add a product</Link></div>
    </div>
    {products.length ? <div className="seller-product-list">{products.map((product) => <div className="seller-product-row" key={product.id}>
      <Link className="seller-product-row--link" href={`/seller/products/${product.id}/edit`}>
        <div className="seller-product-row__identity"><span className={`seller-product-swatch seller-product-swatch--${product.status}`} aria-hidden="true" /><div><strong>{product.name}</strong><small>Added {new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(product.created_at))}</small></div></div>
        <div className="seller-product-row__details"><span className={`seller-product-status seller-product-status--${product.status}`}>{product.status}</span><span>{product.inventory_count} in stock</span><strong>{formatPrice(product.price, product.currency)}</strong><span className="seller-product-edit">Edit</span></div>
      </Link>
      {product.status !== 'archived' && <ArchiveProductForm productId={product.id} productName={product.name} />}
    </div>)}</div> : <div className="seller-products-empty"><span className="seller-products-empty__index">01</span><div><h3>Your catalog is ready for its first listing.</h3><p>Create a draft, set its price and inventory, then publish when it is ready for shoppers.</p></div></div>}
    {totalProducts > products.length && <p className="seller-dashboard-note">Showing the latest {products.length} listings.</p>}
  </section>
}
