import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { AddToCartForm } from '@/components/cart/cart-controls'
import { getPublicProduct } from '@/lib/marketplace/catalog'
import { marketplaceDemoEnabled } from '@/lib/marketplace/demo-mode'
import { formatMoney } from '@/lib/marketplace/money'

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const demoMode = marketplaceDemoEnabled()
  const product = await getPublicProduct(slug)
  if (!product) notFound()
  const availableInventory = Math.max(0, product.inventory_count - product.reserved_count)

  return (
    <main className="product-page">
      <header className="site-header product-page__header"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><Link className="icon-link" href="/">Continue browsing <ArrowUpRight size={14} /></Link></header>
      <div className="product-page__content">
        <Link className="product-back" href="/"><ArrowLeft size={15} /> Back to the collection</Link>
        <div className="product-detail-layout">
          <div className="product-detail-image"><Image src={product.image_url || '/placeholder.svg'} alt={product.name} fill priority sizes="(max-width: 760px) 100vw, 55vw" /></div>
          <article className="product-detail-copy">
            {demoMode && <span className="demo-pill">DEMO LISTING · NO CHECKOUT</span>}
            <p className="eyebrow">{product.category?.name ?? 'Independent design'}</p>
            <h1>{product.name}</h1>
            <p className="product-detail-maker">Made by <strong>{demoMode && product.seller?.store_slug ? <Link href={`/stores/${product.seller.store_slug}`}>{product.seller.store_name}</Link> : product.seller?.store_name ?? 'Independent maker'}</strong></p>
            <p className="product-detail-price">{formatMoney(product.price, product.currency)}</p>
            <div className="product-detail-rule" />
            <p className="product-detail-description">{product.description || 'A considered piece from an independent maker, made with care and chosen to stay.'}</p>
            <p className={`stock-note ${availableInventory > 0 ? '' : 'stock-note--out'}`}>{availableInventory > 0 ? `${availableInventory} available` : 'Currently unavailable'}</p>
            {demoMode ? <div className="demo-cart-block"><button className="button button--dark product-detail-button" type="button" disabled>Add to bag unavailable in demo</button><p className="product-detail-note">Demo listings never enter the real cart. Checkout and payments are disabled.</p></div> : <AddToCartForm productId={product.id} inventory={availableInventory} />}
            {product.seller?.biography && <div className="seller-story"><p className="eyebrow">A note from the maker</p><p>{product.seller.biography}</p></div>}
          </article>
        </div>
      </div>
      <footer className="site-footer"><Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link><span>Independent things, thoughtfully found.</span><div><Link href="/#categories">Shop</Link><Link href="/#makers">Our story</Link></div><small>© 2026 MarketPlace.</small></footer>
    </main>
  )
}
