import type { CatalogCategory, CatalogProduct, PublicSeller } from '@/lib/marketplace/catalog'

type DemoSeller = PublicSeller & { store_slug: string }

export const demoCategories: CatalogCategory[] = [
  { id: 'demo-category-home', name: 'Home & Living', slug: 'home-living' },
  { id: 'demo-category-ceramics', name: 'Ceramics', slug: 'ceramics' },
  { id: 'demo-category-textiles', name: 'Textiles', slug: 'textiles' },
  { id: 'demo-category-jewellery', name: 'Jewellery', slug: 'jewellery' },
  { id: 'demo-category-wellness', name: 'Wellness', slug: 'wellness' },
]

export const demoSellers: DemoSeller[] = [
  {
    id: 'demo-store-studio-north',
    store_slug: 'studio-north',
    store_name: 'Studio North',
    biography: 'Quiet, useful objects for everyday rituals. Designed in Lagos and made in small, thoughtful runs.',
  },
  {
    id: 'demo-store-loom-and-line',
    store_slug: 'loom-and-line',
    store_name: 'Loom & Line',
    biography: 'Textiles with a softer footprint, woven by a small team of independent makers in Ibadan.',
  },
  {
    id: 'demo-store-asa-objects',
    store_slug: 'asa-objects',
    store_name: 'Àṣà Objects',
    biography: 'Modern keepsakes inspired by familiar forms, careful materials, and the art of making things last.',
  },
]

const categoryBySlug = new Map(demoCategories.map((category) => [category.slug, category]))
const sellerBySlug = new Map(demoSellers.map((seller) => [seller.store_slug, seller]))

function demoProduct(input: {
  id: string
  seller: string
  category: string
  name: string
  slug: string
  description: string
  price: string
  inventory: number
  image: string
  daysAgo: number
}): CatalogProduct {
  const seller = sellerBySlug.get(input.seller)!
  const category = categoryBySlug.get(input.category)!
  const createdAt = new Date(Date.UTC(2026, 10, 28 - input.daysAgo, 10)).toISOString()
  return {
    id: `demo-product-${input.id}`,
    seller_id: seller.id,
    category_id: category.id,
    name: input.name,
    slug: input.slug,
    description: input.description,
    price: input.price,
    currency: 'NGN',
    inventory_count: input.inventory,
    reserved_count: 0,
    image_url: input.image,
    created_at: createdAt,
    category,
    seller,
  }
}

export const demoProducts: CatalogProduct[] = [
  demoProduct({ id: 'stoneware-vase', seller: 'studio-north', category: 'ceramics', name: 'Sculpted Stoneware Vase', slug: 'demo-sculpted-stoneware-vase', description: 'A softly sculpted, hand-finished stoneware vase with a warm matte glaze. Made in small batches for a favourite stem or a quiet corner.', price: '38500.00', inventory: 6, image: '/product-vase.png', daysAgo: 1 }),
  demoProduct({ id: 'clay-table-lamp', seller: 'studio-north', category: 'home-living', name: 'Dawn Clay Table Lamp', slug: 'demo-dawn-clay-table-lamp', description: 'A tactile ceramic base and warm, easy light make this a gentle companion for a bedside table or reading nook.', price: '68500.00', inventory: 3, image: '/product-lamp.png', daysAgo: 2 }),
  demoProduct({ id: 'everyday-tote', seller: 'loom-and-line', category: 'textiles', name: 'Everyday Market Tote', slug: 'demo-everyday-market-tote', description: 'A sturdy woven cotton carryall with comfortable shoulder straps and room for a market day, a book, and a little more.', price: '18500.00', inventory: 14, image: '/product-tote.png', daysAgo: 3 }),
  demoProduct({ id: 'linen-table-runner', seller: 'loom-and-line', category: 'home-living', name: 'Oatmeal Linen Table Runner', slug: 'demo-oatmeal-linen-runner', description: 'Washed, naturally textured linen in a soft oatmeal shade. A relaxed finishing touch for shared meals and slow mornings.', price: '24500.00', inventory: 2, image: '/marketplace-editorial.png', daysAgo: 4 }),
  demoProduct({ id: 'stoneware-cup', seller: 'studio-north', category: 'ceramics', name: 'Everyday Stoneware Cup', slug: 'demo-everyday-stoneware-cup', description: 'A hand-finished cup with a comfortable shape and subtle glaze variation. Each piece has its own small, lovely differences.', price: '12500.00', inventory: 18, image: '/product-ceramics.png', daysAgo: 5 }),
  demoProduct({ id: 'woven-wall-basket', seller: 'loom-and-line', category: 'home-living', name: 'Coastal Woven Wall Basket', slug: 'demo-coastal-wall-basket', description: 'A light, handwoven accent basket that brings natural texture to a hallway, bedroom, or favourite reading spot.', price: '32000.00', inventory: 0, image: '/product-tote.png', daysAgo: 6 }),
  demoProduct({ id: 'brass-hoops', seller: 'asa-objects', category: 'jewellery', name: 'Everyday Brass Hoops', slug: 'demo-everyday-brass-hoops', description: 'Lightweight, gently brushed brass hoops shaped by hand. A simple everyday pair, made to wear often and keep for years.', price: '22000.00', inventory: 9, image: '/product-vase.png', daysAgo: 7 }),
  demoProduct({ id: 'beaded-necklace', seller: 'asa-objects', category: 'jewellery', name: 'Riverstone Bead Necklace', slug: 'demo-riverstone-bead-necklace', description: 'A considered mix of polished stone and warm-toned beads, finished with an adjustable clasp for easy layering.', price: '34500.00', inventory: 4, image: '/product-ceramics.png', daysAgo: 8 }),
  demoProduct({ id: 'botanical-soap', seller: 'asa-objects', category: 'wellness', name: 'Citrus & Shea Bath Bar Set', slug: 'demo-citrus-shea-bath-bars', description: 'A set of three small-batch bath bars with a creamy lather and a fresh, bright citrus scent. Wrapped in recyclable paper.', price: '9800.00', inventory: 21, image: '/product-vase.png', daysAgo: 9 }),
  demoProduct({ id: 'woven-cushion', seller: 'loom-and-line', category: 'textiles', name: 'Indigo Loom Cushion Cover', slug: 'demo-indigo-loom-cushion', description: 'A richly textured cotton cushion cover in deep indigo, woven on a traditional loom and finished with a discreet zip.', price: '28000.00', inventory: 5, image: '/product-tote.png', daysAgo: 10 }),
  demoProduct({ id: 'incense-holder', seller: 'studio-north', category: 'wellness', name: 'Still Morning Incense Holder', slug: 'demo-still-morning-incense-holder', description: 'A small sculptural ceramic piece for a slower start to the day. Glazed by hand and easy to wipe clean.', price: '14500.00', inventory: 1, image: '/product-ceramics.png', daysAgo: 12 }),
  demoProduct({ id: 'clay-serving-bowl', seller: 'asa-objects', category: 'ceramics', name: 'Sunday Clay Serving Bowl', slug: 'demo-sunday-clay-serving-bowl', description: 'A generous serving bowl with a softly irregular rim and earthy glaze, made for fruit on the counter or a shared table.', price: '42000.00', inventory: 7, image: '/product-vase.png', daysAgo: 13 }),
]

export function getDemoProductBySlug(slug: string) {
  return demoProducts.find((product) => product.slug === slug) ?? null
}

export function getDemoSellerBySlug(slug: string) {
  return demoSellers.find((seller) => seller.store_slug === slug) ?? null
}

export function getDemoProductsBySeller(sellerId: string) {
  return demoProducts.filter((product) => product.seller_id === sellerId)
}

export const demoOrderSamples = [
  {
    id: 'DEMO-2048',
    customer: 'Amara Okafor',
    placed: '2026-11-24T10:30:00.000Z',
    city: 'Lagos, Nigeria',
    payment: 'Not taken · checkout disabled',
    items: [
      { id: 'demo-line-1', seller: 'Studio North', product: 'Everyday Stoneware Cup', quantity: 2, amount: '25000.00', status: 'processing' as const, carrier: null, tracking: null, updated: '2026-11-24T13:00:00.000Z' },
      { id: 'demo-line-2', seller: 'Loom & Line', product: 'Everyday Market Tote', quantity: 1, amount: '18500.00', status: 'shipped' as const, carrier: 'Demo City Courier', tracking: 'DEMO-LAG-2048', updated: '2026-11-25T09:15:00.000Z' },
    ],
  },
  {
    id: 'DEMO-2041',
    customer: 'Tomi Adeyemi',
    placed: '2026-11-22T08:00:00.000Z',
    city: 'Ibadan, Nigeria',
    payment: 'Not taken · checkout disabled',
    items: [
      { id: 'demo-line-3', seller: 'Àṣà Objects', product: 'Everyday Brass Hoops', quantity: 1, amount: '22000.00', status: 'delivered' as const, carrier: 'Demo Home Delivery', tracking: 'DEMO-IBA-2041', updated: '2026-11-24T15:30:00.000Z' },
    ],
  },
]

export type DemoFulfillmentStatus = 'processing' | 'shipped' | 'delivered'
