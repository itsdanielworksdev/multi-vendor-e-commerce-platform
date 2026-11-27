'use client'

import Image from 'next/image'
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, Menu, Search, ShoppingBag, Sparkles, X } from 'lucide-react'
import type { CatalogCategory, CatalogProduct } from '@/lib/marketplace/catalog'

type Props = { products: CatalogProduct[]; categories: CatalogCategory[]; error?: boolean }
const pageSize = 8

function formatPrice(price: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(price)
  } catch {
    return `${currency} ${price.toFixed(2)}`
  }
}

export function MarketplaceStorefront({ products, categories, error = false }: Props) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    const result = products.filter((product) => {
      const matchesQuery = !normalizedQuery || `${product.name} ${product.seller?.store_name ?? ''} ${product.category?.name ?? ''} ${product.description}`.toLowerCase().includes(normalizedQuery)
      return matchesQuery && (category === 'all' || product.category?.slug === category)
    })
    if (sort === 'price-low') result.sort((a, b) => a.price - b.price)
    if (sort === 'price-high') result.sort((a, b) => b.price - a.price)
    if (sort === 'newest') result.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    return result
  }, [products, query, category, sort])

  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / pageSize))
  const visibleProducts = filteredProducts.slice((page - 1) * pageSize, page * pageSize)
  const changeQuery = (value: string) => { setQuery(value); setPage(1) }
  const changeCategory = (value: string) => { setCategory(value); setPage(1) }
  const changeSort = (value: string) => { setSort(value); setPage(1) }

  return (
    <main>
      <div className="announcement"><Sparkles size={13} aria-hidden="true" /><span>Good things, made by good people.</span><a href="#makers">Meet the makers <ArrowRight size={13} aria-hidden="true" /></a></div>
      <header className="site-header">
        <a className="wordmark" href="#top" aria-label="MarketPlace home"><span className="wordmark__mark">m.</span><span>marketplace</span></a>
        <nav className={`main-nav ${mobileMenuOpen ? 'main-nav--open' : ''}`} aria-label="Main navigation">
          <a href="#discover" onClick={() => setMobileMenuOpen(false)}>Discover</a><a href="#categories" onClick={() => setMobileMenuOpen(false)}>Categories</a><a href="#makers" onClick={() => setMobileMenuOpen(false)}>Our makers</a>
        </nav>
        <div className="header-actions">
          <label className="search-box"><Search size={17} aria-hidden="true" /><span className="sr-only">Search products</span><input value={query} onChange={(event) => changeQuery(event.target.value)} placeholder="Search the good stuff" /></label>
          <a className="icon-link account-link account-link--primary" href="/auth/login">Sign in</a><a className="icon-link account-link" href="/auth/sign-up">Sell with us</a>
          <span className="bag-link bag-link--preview" aria-label="Shopping bag will be available in a future stage"><ShoppingBag size={19} strokeWidth={1.7} /><span>Soon</span></span>
          <button className="mobile-menu-button" onClick={() => setMobileMenuOpen((open) => !open)} aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileMenuOpen}>{mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}</button>
        </div>
      </header>
      <div className="category-strip" aria-label="Shop categories">{categories.map((item) => <a href="#discover" key={item.id} onClick={() => changeCategory(item.slug)}>{item.name}</a>)}<a href="#discover" onClick={() => changeCategory('all')}>All finds</a></div>

      <section className="hero" id="top" aria-labelledby="hero-title">
        <div className="hero-copy"><p className="eyebrow"><span className="eyebrow-dot" /> A marketplace with a point of view</p><h1 id="hero-title">Good things<br />have <em>good</em> stories.</h1><p className="hero-description">Thoughtful finds from independent makers around the world. Made with care, chosen to stay.</p><a className="button button--dark" href="#discover">Explore the collection <ArrowRight size={16} /></a><div className="hero-note"><span className="hero-note__line" /><span>Small batches. Big heart.</span></div></div>
        <div className="hero-visual"><Image src="/marketplace-editorial.png" alt="Handmade ceramic vase and linen in a sunlit maker’s studio" fill priority sizes="(max-width: 760px) 100vw, 54vw" className="hero-image" /><div className="hero-image-caption"><span>THE SLOW HOME EDIT</span><span>01 — 04</span></div><div className="hero-sticker"><span>Made by<br />real people</span><ArrowDown size={15} /></div></div>
      </section>

      <section className="trust-row" aria-label="Marketplace values"><div><span className="trust-number">01</span><span>Independent by nature</span></div><div><span className="trust-number">02</span><span>Made with intention</span></div><div><span className="trust-number">03</span><span>Good from the get-go</span></div><a href="#makers">How we choose <ArrowUpRight size={14} /></a></section>

      <section className="section category-section" id="categories"><div className="section-heading"><div><p className="eyebrow">A little of everything, a lot of meaning</p><h2>Find your kind of <em>thing.</em></h2></div><a className="text-link" href="#discover">Browse all categories <ArrowRight size={15} /></a></div><div className="category-grid">{categories.slice(0, 3).map((item, index) => <a href="#discover" onClick={() => changeCategory(item.slug)} className={`category-card category-card--${index + 1}`} key={item.id}><Image src={index === 1 ? '/product-tote.png' : index === 2 ? '/product-vase.png' : '/product-ceramics.png'} alt="" fill sizes="(max-width: 700px) 90vw, 30vw" /><span className="category-index">0{index + 1}</span><span className="category-info"><span><strong>{item.name}</strong><small>Thoughtful finds, made to last</small></span><span className="category-arrow"><ArrowUpRight size={17} /></span></span></a>)}</div></section>

      <section className="section products-section" id="discover" aria-labelledby="catalog-title">
        <div className="section-heading"><div><p className="eyebrow">Independent makers · considered finds</p><h2 id="catalog-title">The good <em>stuff.</em></h2></div><span className="catalog-count">{filteredProducts.length} {filteredProducts.length === 1 ? 'find' : 'finds'}</span></div>
        <div className="catalog-toolbar">
          <label className="catalog-filter"><span>Category</span><select value={category} onChange={(event) => changeCategory(event.target.value)}><option value="all">All categories</option>{categories.map((item) => <option value={item.slug} key={item.id}>{item.name}</option>)}</select></label>
          <label className="catalog-filter"><span>Sort by</span><select value={sort} onChange={(event) => changeSort(event.target.value)}><option value="newest">Newest</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
          <label className="catalog-search"><Search size={16} aria-hidden="true" /><span className="sr-only">Search catalog</span><input value={query} onChange={(event) => changeQuery(event.target.value)} placeholder="Search products and makers" /></label>
        </div>
        {error ? <div className="catalog-state" role="alert"><h3>We couldn’t load the collection.</h3><p>Please refresh in a moment to try again.</p></div> : visibleProducts.length ? <div className="product-grid">{visibleProducts.map((product) => <article className="product-card" key={product.id}><a className="product-card__image" href={`/products/${encodeURIComponent(product.slug)}`} aria-label={`View ${product.name}`}><Image src={product.image_url || '/placeholder.svg'} alt={product.name} fill sizes="(max-width: 620px) 45vw, (max-width: 1000px) 30vw, 23vw" /><span className="product-badge">INDEPENDENT MAKER</span></a><div className="product-details"><div><a className="product-name" href={`/products/${encodeURIComponent(product.slug)}`}>{product.name}</a><p>{product.seller?.store_name ?? 'Independent maker'}</p></div><span className="product-price">{formatPrice(product.price, product.currency)}</span></div></article>)}</div> : <div className="empty-search"><Search size={24} /><p>{error ? 'The collection is unavailable.' : products.length ? 'No finds match those filters.' : 'The collection is being curated.'}</p>{(query || category !== 'all') && <button onClick={() => { changeQuery(''); changeCategory('all') }}>Clear filters</button>}</div>}
        {!error && pageCount > 1 && <nav className="pagination" aria-label="Catalog pages"><button onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1}>Previous</button><span>Page {page} of {pageCount}</span><button onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page === pageCount}>Next</button></nav>}
      </section>

      <section className="maker-banner" id="makers"><div className="maker-banner__copy"><p className="eyebrow"><span className="eyebrow-dot" /> PEOPLE OVER PRODUCTS</p><h2>Behind every good thing<br />is a <em>good human.</em></h2><p>We bring together independent makers who care about how things are made, and the people who make them.</p><a className="button button--light" href="/auth/sign-up">Start a seller application <ArrowRight size={16} /></a></div><div className="maker-banner__detail"><span className="maker-banner__asterisk">✳</span><span>Small business.<br />Big beautiful ideas.</span></div></section>
      <section className="newsletter"><div><p className="eyebrow">A thoughtful note, now and then</p><h2>Good things in your <em>inbox.</em></h2></div><p className="newsletter-note">Our makers, new finds, and the occasional nice surprise. Newsletter signup will arrive in a later release.</p></section>
      <footer className="site-footer"><a className="wordmark" href="#top"><span className="wordmark__mark">m.</span><span>marketplace</span></a><span>Independent things, thoughtfully found.</span><div><a href="#categories">Shop</a><a href="#makers">Our story</a><a href="/auth/sign-up">Maker information</a></div><small>© 2026 MarketPlace. Account access is now enabled.</small></footer>
    </main>
  )
}
