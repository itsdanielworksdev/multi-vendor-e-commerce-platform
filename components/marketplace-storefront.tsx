'use client'

import Image from 'next/image'
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, Menu, Search, ShoppingBag, Sparkles, X } from 'lucide-react'

const products = [
  { name: 'Everyday espresso cup', maker: 'Morrow Ceramics', price: '$28', category: 'Home & living', image: '/product-ceramics.png', tone: 'product-card__image--cream' },
  { name: 'Forma table lamp', maker: 'Studio Noma', price: '$148', category: 'Home & living', image: '/product-lamp.png', tone: 'product-card__image--clay' },
  { name: 'Market day tote', maker: 'Common Thread', price: '$42', category: 'Accessories', image: '/product-tote.png', tone: 'product-card__image--sage' },
  { name: 'Small tide vase', maker: 'Good Form Glass', price: '$64', category: 'Home & living', image: '/product-vase.png', tone: 'product-card__image--blue' },
]

const categories = [
  { label: 'Home & living', count: 'Objects for slower mornings', image: '/product-ceramics.png', className: 'category-card--home' },
  { label: 'Wear it well', count: 'Thoughtful everyday pieces', image: '/product-tote.png', className: 'category-card--wear' },
  { label: 'Objects & art', count: 'Made to keep and pass on', image: '/product-vase.png', className: 'category-card--objects' },
]

export function MarketplaceStorefront() {
  const [query, setQuery] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    if (!normalizedQuery) return products
    return products.filter((product) => `${product.name} ${product.maker} ${product.category}`.toLowerCase().includes(normalizedQuery))
  }, [query])

  return (
    <main>
      <div className="announcement"><Sparkles size={13} aria-hidden="true" /><span>Good things, made by good people.</span><a href="#makers">Meet the makers <ArrowRight size={13} aria-hidden="true" /></a></div>
      <header className="site-header">
        <a className="wordmark" href="#top" aria-label="MarketPlace home"><span className="wordmark__mark">m.</span><span>marketplace</span></a>
        <nav className={`main-nav ${mobileMenuOpen ? 'main-nav--open' : ''}`} aria-label="Main navigation">
          <a href="#discover" onClick={() => setMobileMenuOpen(false)}>Discover</a><a href="#categories" onClick={() => setMobileMenuOpen(false)}>Categories</a><a href="#makers" onClick={() => setMobileMenuOpen(false)}>Our makers</a>
        </nav>
        <div className="header-actions">
          <label className="search-box"><Search size={17} aria-hidden="true" /><span className="sr-only">Search products</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the good stuff" /></label>
          <a className="icon-link account-link account-link--primary" href="/auth/login">Sign in</a><a className="icon-link account-link" href="/auth/sign-up">Sell with us</a>
          <span className="bag-link bag-link--preview" aria-label="Shopping bag will be available in a future stage"><ShoppingBag size={19} strokeWidth={1.7} /><span>Soon</span></span>
          <button className="mobile-menu-button" onClick={() => setMobileMenuOpen((open) => !open)} aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileMenuOpen}>{mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}</button>
        </div>
      </header>
      <div className="category-strip" aria-label="Shop categories"><a href="#categories">Home <span>·</span> Living</a><a href="#categories">Clothing <span>·</span> Accessories</a><a href="#categories">Art <span>·</span> Objects</a><a href="#categories">Food <span>·</span> Pantry</a><a href="#categories">Gifts <span>·</span> Under $50</a></div>

      <section className="hero" id="top" aria-labelledby="hero-title">
        <div className="hero-copy"><p className="eyebrow"><span className="eyebrow-dot" /> A marketplace with a point of view</p><h1 id="hero-title">Good things<br />have <em>good</em> stories.</h1><p className="hero-description">Thoughtful finds from independent makers around the world. Made with care, chosen to stay.</p><a className="button button--dark" href="#discover">Explore the collection <ArrowRight size={16} /></a><div className="hero-note"><span className="hero-note__line" /><span>Small batches. Big heart.</span></div></div>
        <div className="hero-visual"><Image src="/marketplace-editorial.png" alt="Handmade ceramic vase and linen in a sunlit maker's studio" fill priority sizes="(max-width: 760px) 100vw, 54vw" className="hero-image" /><div className="hero-image-caption"><span>THE SLOW HOME EDIT</span><span>01 — 04</span></div><div className="hero-sticker"><span>Made by<br />real people</span><ArrowDown size={15} /></div></div>
      </section>

      <section className="trust-row" aria-label="Marketplace values"><div><span className="trust-number">01</span><span>Independent by nature</span></div><div><span className="trust-number">02</span><span>Made with intention</span></div><div><span className="trust-number">03</span><span>Good from the get-go</span></div><a href="#makers">How we choose <ArrowUpRight size={14} /></a></section>

      <section className="section category-section" id="categories"><div className="section-heading"><div><p className="eyebrow">A little of everything, a lot of meaning</p><h2>Find your kind of <em>thing.</em></h2></div><a className="text-link" href="#discover">Browse all categories <ArrowRight size={15} /></a></div><div className="category-grid">{categories.map((category, index) => <a href="#discover" className={`category-card ${category.className}`} key={category.label}><Image src={category.image} alt="" fill sizes="(max-width: 700px) 90vw, 30vw" /><span className="category-index">0{index + 1}</span><span className="category-info"><span><strong>{category.label}</strong><small>{category.count}</small></span><span className="category-arrow"><ArrowUpRight size={17} /></span></span></a>)}</div></section>

      <section className="section products-section" id="discover"><div className="section-heading"><div><p className="eyebrow">Sample collection · secure catalog database is ready</p><h2>{query ? 'Found for ' : 'The good '}<em>{query ? `“${query}”` : 'stuff.'}</em></h2></div><a className="text-link" href="#categories">See the whole collection <ArrowRight size={15} /></a></div>{filteredProducts.length ? <div className="product-grid">{filteredProducts.map((product) => <article className="product-card" key={product.name}><div className={`product-card__image ${product.tone}`}><Image src={product.image} alt={product.name} fill sizes="(max-width: 620px) 45vw, (max-width: 1000px) 30vw, 23vw" /><span className="product-badge">SAMPLE ITEM</span></div><div className="product-details"><div><span className="product-name">{product.name}</span><p>{product.maker}</p></div><span className="product-price">{product.price}</span></div></article>)}</div> : <div className="empty-search"><Search size={24} /><p>No finds for “{query}” just yet.</p><button onClick={() => setQuery('')}>Clear search</button></div>}</section>

      <section className="maker-banner" id="makers"><div className="maker-banner__copy"><p className="eyebrow"><span className="eyebrow-dot" /> PEOPLE OVER PRODUCTS</p><h2>Behind every good thing<br />is a <em>good human.</em></h2><p>We bring together independent makers who care about how things are made, and the people who make them.</p><a className="button button--light" href="/auth/sign-up">Start a seller application <ArrowRight size={16} /></a></div><div className="maker-banner__detail"><span className="maker-banner__asterisk">✳</span><span>Small business.<br />Big beautiful ideas.</span></div></section>

      <section className="newsletter"><div><p className="eyebrow">A thoughtful note, now and then</p><h2>Good things in your <em>inbox.</em></h2></div><p className="newsletter-note">Our makers, new finds, and the occasional nice surprise. Newsletter signup will arrive in a later release.</p></section>
      <footer className="site-footer"><a className="wordmark" href="#top"><span className="wordmark__mark">m.</span><span>marketplace</span></a><span>Independent things, thoughtfully found.</span><div><a href="#categories">Shop</a><a href="#makers">Our story</a><a href="/auth/sign-up">Maker information</a></div><small>© 2026 MarketPlace. Account access is now enabled.</small></footer>
    </main>
  )
}
