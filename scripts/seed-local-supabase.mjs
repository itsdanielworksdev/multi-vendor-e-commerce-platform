import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './local-supabase-env.mjs'

const env = readLocalSupabaseEnv()
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.LOCAL_SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const password = 'LocalOnly-Marketplace!2026'
const accounts = [
  { email: 'customer@marketplace.local.test', displayName: 'Local Test Customer', role: 'customer' },
  { email: 'customer-two@marketplace.local.test', displayName: 'Local Test Customer Two', role: 'customer', storeName: 'Pending Test Application', sellerStatus: 'pending' },
  { email: 'seller@marketplace.local.test', displayName: 'Local Test Seller', role: 'seller', storeName: 'Local Test Studio' },
  { email: 'seller-peer@marketplace.local.test', displayName: 'Local Test Peer Seller', role: 'seller', storeName: 'Local Peer Studio' },
  { email: 'admin@marketplace.local.test', displayName: 'Local Test Admin', role: 'admin' },
]

async function ensureAccount(account) {
  const created = await supabase.auth.admin.createUser({
    email: account.email,
    password,
    email_confirm: true,
    user_metadata: { display_name: account.displayName },
  })

  let user = created.data.user
  if (created.error) {
    const listed = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 })
    if (listed.error) throw listed.error
    user = listed.data.users.find((candidate) => candidate.email === account.email)
    if (!user) throw created.error
    const updated = await supabase.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true,
      user_metadata: { display_name: account.displayName },
    })
    if (updated.error) throw updated.error
    user = updated.data.user
  }

  if (!user) throw new Error(`Could not provision local account ${account.email}`)
  const profile = await supabase.from('profiles').upsert({
    id: user.id,
    role: account.role,
    display_name: account.displayName,
  }, { onConflict: 'id' })
  if (profile.error) throw profile.error

  if (account.storeName) {
    const seller = await supabase.from('seller_profiles').upsert({
      id: user.id,
      store_name: account.storeName,
      biography: 'Disposable local-only marketplace fixture.',
      status: account.sellerStatus ?? 'approved',
    }, { onConflict: 'id' })
    if (seller.error) throw seller.error
  }

  return user
}

const users = {}
for (const account of accounts) users[account.email] = await ensureAccount(account)

const categoryFixtures = [
  { id: '10000000-0000-4000-8000-000000000001', name: 'Local Test Goods', slug: 'local-test-goods', description: 'Seeded only into the local Supabase stack.', position: 0 },
  { id: '10000000-0000-4000-8000-000000000002', name: 'Local Home & Living', slug: 'local-home-living', description: 'Disposable category fixture for catalog and admin testing.', position: 1 },
  { id: '10000000-0000-4000-8000-000000000003', name: 'Local Accessories', slug: 'local-accessories', description: 'Disposable category fixture for catalog and search testing.', position: 2 },
]
const categories = {}
for (const fixture of categoryFixtures) {
  const result = await supabase.from('categories').upsert({
    ...fixture,
    is_active: true,
  }, { onConflict: 'slug' }).select('id').single()
  if (result.error) throw result.error
  categories[fixture.slug] = result.data.id
}

const customerId = users['customer@marketplace.local.test'].id
const sellerId = users['seller@marketplace.local.test'].id
const peerSellerId = users['seller-peer@marketplace.local.test'].id
const products = [
  {
    seller_id: sellerId,
    category_id: categories['local-test-goods'],
    name: 'Local Inventory Test Item',
    slug: 'local-inventory-test-item',
    description: 'Five units for authenticated inventory and reservation tests.',
    price: 12.5,
    currency: 'USD',
    inventory_count: 5,
    status: 'active',
  },
  {
    seller_id: peerSellerId,
    category_id: categories['local-test-goods'],
    name: 'Local Draft Permission Fixture',
    slug: 'local-draft-permission-fixture',
    description: 'A draft listing used to test seller isolation.',
    price: 18,
    currency: 'USD',
    inventory_count: 3,
    status: 'draft',
  },
  {
    seller_id: sellerId,
    category_id: categories['local-home-living'],
    name: 'Local Ceramic Table Lamp',
    slug: 'local-ceramic-table-lamp',
    description: 'A sample NGN listing for category, price, and stock filtering.',
    price: 28500,
    currency: 'NGN',
    inventory_count: 8,
    status: 'active',
  },
  {
    seller_id: sellerId,
    category_id: categories['local-accessories'],
    name: 'Local Woven Tote',
    slug: 'local-woven-tote',
    description: 'A low-stock sample listing in a second customer-facing category.',
    price: 9500,
    currency: 'NGN',
    inventory_count: 2,
    status: 'active',
  },
  {
    seller_id: peerSellerId,
    category_id: categories['local-accessories'],
    name: 'Local Canvas Backpack',
    slug: 'local-canvas-backpack',
    description: 'An approved peer seller listing for multi-vendor browsing.',
    price: 42000,
    currency: 'NGN',
    inventory_count: 12,
    status: 'active',
  },
  {
    seller_id: peerSellerId,
    category_id: categories['local-test-goods'],
    name: 'Local Peer Order Sample',
    slug: 'local-peer-order-sample',
    description: 'An active legacy USD fixture used only in the cancelled sample order.',
    price: 42,
    currency: 'USD',
    inventory_count: 4,
    status: 'active',
  },
]
for (const product of products) {
  const result = await supabase.from('products').upsert(product, { onConflict: 'slug' })
  if (result.error) throw result.error
}

const addresses = [
  {
    id: '20000000-0000-4000-8000-000000000001', user_id: customerId,
    recipient_name: 'Local Test Customer', phone: '+1 555 0100', address_line1: '10 Local Test Street',
    city: 'Testville', region: 'CA', postal_code: '90000', country: 'US', is_default: true,
  },
  {
    id: '20000000-0000-4000-8000-000000000002', user_id: customerId,
    recipient_name: 'Local Test Customer', phone: '+1 555 0100', address_line1: '22 Sample Avenue',
    address_line2: 'Unit 4', city: 'Testville', region: 'CA', postal_code: '90001', country: 'US', is_default: false,
  },
]
for (const address of addresses) {
  const result = await supabase.from('customer_addresses').upsert(address, { onConflict: 'id' })
  if (result.error) throw result.error
}

const [inventoryProduct, peerOrderProduct] = await Promise.all([
  supabase.from('products').select('id').eq('slug', 'local-inventory-test-item').single(),
  supabase.from('products').select('id').eq('slug', 'local-peer-order-sample').single(),
])
if (inventoryProduct.error) throw inventoryProduct.error
if (peerOrderProduct.error) throw peerOrderProduct.error

const cart = await supabase.from('carts').upsert({ user_id: customerId }, { onConflict: 'user_id' }).select('id').single()
if (cart.error) throw cart.error
const cartItem = await supabase.from('cart_items').upsert({
  cart_id: cart.data.id,
  product_id: inventoryProduct.data.id,
  quantity: 1,
}, { onConflict: 'cart_id,product_id' })
if (cartItem.error) throw cartItem.error

const order = await supabase.from('orders').upsert({
  id: '30000000-0000-4000-8000-000000000001',
  buyer_id: customerId,
  is_demo: false,
  status: 'cancelled',
  currency: 'USD',
  subtotal: 54.5,
  shipping_total: 0,
  total: 54.5,
  shipping_name: 'Local Test Customer',
  shipping_address: {
    phone: '+1 555 0100', address_line1: '10 Local Test Street', address_line2: null,
    city: 'Testville', region: 'CA', postal_code: '90000', country: 'US',
  },
}, { onConflict: 'id' })
if (order.error) throw order.error

const orderItems = [
  {
    id: '40000000-0000-4000-8000-000000000001', order_id: '30000000-0000-4000-8000-000000000001',
    product_id: inventoryProduct.data.id, seller_id: sellerId,
    product_name: 'Local Inventory Test Item', quantity: 1, unit_price: 12.5, currency: 'USD',
  },
  {
    id: '40000000-0000-4000-8000-000000000002', order_id: '30000000-0000-4000-8000-000000000001',
    product_id: peerOrderProduct.data.id, seller_id: peerSellerId,
    product_name: 'Local Peer Order Sample', quantity: 1, unit_price: 42, currency: 'USD',
  },
]
for (const item of orderItems) {
  const result = await supabase.from('order_items').upsert(item, { onConflict: 'id' })
  if (result.error) throw result.error
}

const demoOrder = await supabase.from('orders').upsert({
  id: '30000000-0000-4000-8000-000000000002',
  buyer_id: customerId,
  is_demo: true,
  status: 'pending',
  currency: 'USD',
  subtotal: 54.5,
  shipping_total: 0,
  total: 54.5,
  shipping_name: 'Local Test Customer',
  shipping_address: {
    phone: '+1 555 0100', address_line1: '10 Local Test Street', address_line2: null,
    city: 'Testville', region: 'CA', postal_code: '90000', country: 'US',
  },
}, { onConflict: 'id' })
if (demoOrder.error) throw demoOrder.error

const demoOrderItems = [
  {
    id: '40000000-0000-4000-8000-000000000003', order_id: '30000000-0000-4000-8000-000000000002',
    product_id: inventoryProduct.data.id, seller_id: sellerId,
    product_name: 'Local Inventory Test Item', quantity: 1, unit_price: 12.5, currency: 'USD',
    fulfillment_status: 'processing', tracking_carrier: null, tracking_number: null, shipped_at: null, delivered_at: null,
  },
  {
    id: '40000000-0000-4000-8000-000000000004', order_id: '30000000-0000-4000-8000-000000000002',
    product_id: peerOrderProduct.data.id, seller_id: peerSellerId,
    product_name: 'Local Peer Order Sample', quantity: 1, unit_price: 42, currency: 'USD',
    fulfillment_status: 'processing', tracking_carrier: null, tracking_number: null, shipped_at: null, delivered_at: null,
  },
]
for (const item of demoOrderItems) {
  const result = await supabase.from('order_items').upsert(item, { onConflict: 'id' })
  if (result.error) throw result.error
}

console.log('Disposable local Supabase fixtures seeded. Seller stores: 2 approved; seller applicant: 1 pending. Categories: 3; products: 6; addresses: 2; order history: 1 cancelled order and 1 clearly labeled unpaid demo fulfillment order.')
console.log('\nLocal-only account credentials (shared password):')
for (const account of accounts) {
  const roleLabel = account.sellerStatus === 'pending' ? 'customer / pending seller application' : account.role
  console.log(`  ${roleLabel.padEnd(38)} ${account.email}  ${password}`)
}
console.log('\nThese credentials and records are disposable and must never be used outside the local test stack.')
