import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowUpRight, ShoppingBag } from 'lucide-react'
import { getPublicProduct } from '@/lib/marketplace/catalog'

function formatPrice(price: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(price)
  } catch {
    return `${currency} ${price.toFixed(2)}`
  }
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getPublicProduct(slug)
  if (!product) notFound()

  return (
    <main className="product-page">
      <header className="site-header product-page__header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><Link className="icon-link" href="/">Continue browsing <ArrowUpRight size={14} /></Link></header>
      <div className="product-page__content">
        <Link className="product-back" href="/"><ArrowLeft size={15} /> Back to the collection</Link>
        <div className="product-detail-layout">
          <div className="product-detail-image"><Image src={product.image_url || '/placeholder.svg'} alt={product.name} fill priority sizes="(max-width: 760px) 100vw, 55vw" /></div>
          <article className="product-detail-copy">
            <p className="eyebrow">{product.category?.name ?? 'Independent design'}</p>
            <h1>{product.name}</h1>
            <p className="product-detail-maker">Made by <strong>{product.seller?.store_name ?? 'Independent maker'}</strong></p>
            <p className="product-detail-price">{formatPrice(product.price, product.currency)}</p>
            <div className="product-detail-rule" />
            <p className="product-detail-description">{product.description || 'A considered piece from an independent maker, made with care and chosen to stay.'}</p>
            <p className={`stock-note ${product.inventory_count > 0 ? '' : 'stock-note--out'}`}>{product.inventory_count > 0 ? `${product.inventory_count} available` : 'Currently unavailable'}</p>
            <button className="button button--dark product-detail-button" disabled aria-describedby="cart-stage-note"><ShoppingBag size={16} /> Add to bag <span className="product-detail-soon">Coming soon</span></button>
            <p id="cart-stage-note" className="product-detail-note">Shopping bags and checkout arrive in the next release.</p>
            {product.seller?.biography && <div className="seller-story"><p className="eyebrow">A note from the maker</p><p>{product.seller.biography}</p></div>}
          </article>
        </div>
      </div>
      <footer className="site-footer"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><span>Independent things, thoughtfully found.</span><div><Link href="/#categories">Shop</Link><Link href="/#makers">Our story</Link></div><small>© 2026 MarketPlace.</small></footer>
    </main>
  )
}
