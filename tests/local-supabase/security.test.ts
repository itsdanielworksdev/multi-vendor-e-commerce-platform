import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const serviceRoleKey = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY
const password = 'LocalOnly-Marketplace!2026'
const categoryId = '10000000-0000-4000-8000-000000000001'
const productSlug = 'local-inventory-test-item'

if (!url || !anonKey || !serviceRoleKey || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) {
  throw new Error('Security tests require the dedicated loopback-only .env.local.supabase environment.')
}

const fixtureClient = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const emails = {
  customer: 'customer@marketplace.local.test',
  customerTwo: 'customer-two@marketplace.local.test',
  seller: 'seller@marketplace.local.test',
  sellerPeer: 'seller-peer@marketplace.local.test',
  admin: 'admin@marketplace.local.test',
}

let clients: Record<keyof typeof emails, SupabaseClient>
let userIds: Record<keyof typeof emails, string>
let productIds: { inventory: string; peerDraft: string; peerOrder: string }

async function resetFixtureState() {
  const fixtureUsers = [userIds.customer, userIds.customerTwo, userIds.seller, userIds.sellerPeer, userIds.admin]
  const { error: expireMarkError } = await fixtureClient.from('orders')
    .update({ reservation_expires_at: new Date(0).toISOString() })
    .in('buyer_id', fixtureUsers)
    .eq('inventory_reservation_state', 'reserved')
  if (expireMarkError) throw expireMarkError

  const { error: expiryError } = await fixtureClient.rpc('expire_inventory_reservations')
  if (expiryError) throw expiryError

  const { data: carts, error: cartsError } = await fixtureClient.from('carts').select('id').in('user_id', fixtureUsers)
  if (cartsError) throw cartsError
  const cartIds = (carts ?? []).map((cart) => cart.id)
  if (cartIds.length) {
    const { error } = await fixtureClient.from('cart_items').delete().in('cart_id', cartIds)
    if (error) throw error
  }

  const results = await Promise.all([
    fixtureClient.from('carts').delete().in('user_id', fixtureUsers),
    fixtureClient.from('customer_addresses').delete().in('user_id', fixtureUsers),
    fixtureClient.from('orders').delete().in('buyer_id', fixtureUsers),
    fixtureClient.from('profiles').update({ role: 'customer' }).eq('id', userIds.customer),
    fixtureClient.from('profiles').update({ role: 'customer' }).eq('id', userIds.customerTwo),
    fixtureClient.from('profiles').update({ role: 'seller' }).eq('id', userIds.seller),
    fixtureClient.from('profiles').update({ role: 'seller' }).eq('id', userIds.sellerPeer),
    fixtureClient.from('profiles').update({ role: 'admin' }).eq('id', userIds.admin),
    fixtureClient.from('seller_profiles').update({ status: 'pending' }).eq('id', userIds.customerTwo),
    fixtureClient.from('seller_profiles').update({ status: 'approved' }).eq('id', userIds.seller),
    fixtureClient.from('seller_profiles').update({ status: 'approved' }).eq('id', userIds.sellerPeer),
    fixtureClient.from('products').update({ inventory_count: 5, reserved_count: 0, status: 'active', currency: 'USD' }).eq('id', productIds.inventory),
    fixtureClient.from('products').update({ inventory_count: 3, reserved_count: 0, status: 'draft' }).eq('id', productIds.peerDraft),
  ])

  const failed = results.find((result) => result.error)
  if (failed?.error) throw failed.error

  const demoOrder = await fixtureClient.from('orders').upsert({
    id: '30000000-0000-4000-8000-000000000002',
    buyer_id: userIds.customer,
    is_demo: true,
    status: 'pending',
    currency: 'USD',
    subtotal: 54.5,
    shipping_total: 0,
    total: 54.5,
    shipping_name: 'Local Test Customer',
    shipping_address: { address_line1: '10 Local Test Street', city: 'Testville', region: 'CA', postal_code: '90000', country: 'US' },
  }, { onConflict: 'id' })
  if (demoOrder.error) throw demoOrder.error

  const demoItems = await fixtureClient.from('order_items').upsert([
    { id: '40000000-0000-4000-8000-000000000003', order_id: '30000000-0000-4000-8000-000000000002', product_id: productIds.inventory, seller_id: userIds.seller, product_name: 'Local Inventory Test Item', quantity: 1, unit_price: 12.5, currency: 'USD', fulfillment_status: 'processing', tracking_carrier: null, tracking_number: null, shipped_at: null, delivered_at: null },
    { id: '40000000-0000-4000-8000-000000000004', order_id: '30000000-0000-4000-8000-000000000002', product_id: productIds.peerOrder, seller_id: userIds.sellerPeer, product_name: 'Local Peer Order Sample', quantity: 1, unit_price: 42, currency: 'USD', fulfillment_status: 'processing', tracking_carrier: null, tracking_number: null, shipped_at: null, delivered_at: null },
  ], { onConflict: 'id' })
  if (demoItems.error) throw demoItems.error
}

async function addTestAddress(client: SupabaseClient, userId: string) {
  const { data, error } = await client.from('customer_addresses').insert({
    user_id: userId,
    recipient_name: 'Local Reservation Customer',
    phone: '+1 555 0199',
    address_line1: '99 Local Reservation Road',
    city: 'Testville',
    region: 'CA',
    postal_code: '90000',
    country: 'US',
    is_default: true,
  }).select('id').single()
  if (error) throw error
  return data.id
}

async function reserveCart(client: SupabaseClient, addressId: string, idempotencyKey: string) {
  return client.rpc('create_inventory_reservation', {
    p_address_id: addressId,
    p_idempotency_key: idempotencyKey,
  })
}

async function reserveNgnPayment() {
  const { error: currencyError } = await fixtureClient.from('products')
    .update({ currency: 'NGN' })
    .eq('id', productIds.inventory)
  if (currencyError) throw currencyError

  const addressId = await addTestAddress(clients.customer, userIds.customer)
  const added = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 1 })
  if (added.error) throw added.error
  const reserved = await reserveCart(clients.customer, addressId, crypto.randomUUID())
  if (reserved.error) throw reserved.error

  const { data: order, error: orderError } = await fixtureClient.from('orders')
    .select('id,buyer_id,total,currency')
    .eq('id', reserved.data)
    .single()
  if (orderError) throw orderError
  const [whole, fraction = ''] = String(order.total).split('.')
  const amountKobo = (BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, '0'))).toString()
  const reference = `local-${crypto.randomUUID()}`
  const { data: attempt, error: attemptError } = await fixtureClient.from('payment_attempts').insert({
    order_id: order.id,
    buyer_id: order.buyer_id,
    reference,
    amount_kobo: amountKobo,
    currency: order.currency,
    status: 'pending',
  }).select('id').single()
  if (attemptError) throw attemptError
  return { orderId: order.id, amountKobo, reference, attemptId: attempt.id }
}

function paymentResult(input: {
  reference: string
  amountKobo: string
  transactionId: string
  status: 'success' | 'failed' | 'abandoned' | 'pending'
  eventType?: 'charge.success' | 'charge.failed'
}) {
  return {
    p_reference: input.reference,
    p_actual_reference: input.reference,
    p_transaction_id: input.transactionId,
    p_domain: 'test',
    p_status: input.status,
    p_amount_kobo: input.amountKobo,
    p_currency: 'NGN',
    p_paid_at: input.status === 'success' ? new Date().toISOString() : null,
    p_event_type: input.eventType ?? null,
  }
}

async function signedInClient(email: string) {
  const client = createClient(url!, anonKey!, { auth: { autoRefreshToken: false, persistSession: false } })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.user) throw error ?? new Error(`Could not sign in ${email}`)
  return { client, userId: data.user.id }
}

beforeAll(async () => {
  const entries = await Promise.all(Object.entries(emails).map(async ([key, email]) => [key, await signedInClient(email)] as const))
  clients = Object.fromEntries(entries.map(([key, value]) => [key, value.client])) as typeof clients
  userIds = Object.fromEntries(entries.map(([key, value]) => [key, value.userId])) as typeof userIds

  const [inventory, peerDraft, peerOrder] = await Promise.all([
    clients.customer.from('products').select('id').eq('slug', productSlug).single(),
    clients.admin.from('products').select('id').eq('slug', 'local-draft-permission-fixture').single(),
    clients.admin.from('products').select('id').eq('slug', 'local-peer-order-sample').single(),
  ])
  if (inventory.error) throw inventory.error
  if (peerDraft.error) throw peerDraft.error
  if (peerOrder.error) throw peerOrder.error
  productIds = { inventory: inventory.data.id, peerDraft: peerDraft.data.id, peerOrder: peerOrder.data.id }
  await resetFixtureState()
})

beforeEach(async () => {
  await resetFixtureState()
})

afterAll(async () => {
  try {
    if (userIds && productIds) await resetFixtureState()
  } finally {
    await Promise.all(Object.values(clients ?? {}).map((client) => client.auth.signOut()))
  }
})

describe('local Supabase authenticated authorization', () => {
  it('scopes profiles and seller profiles to the owner unless the actor is an admin', async () => {
    const ownProfile = await clients.customer.from('profiles').select('id,role').eq('id', userIds.customer).single()
    const otherProfile = await clients.customer.from('profiles').select('id').eq('id', userIds.seller).maybeSingle()
    const ownSellerProfile = await clients.seller.from('seller_profiles').select('id').eq('id', userIds.seller).single()
    const otherSellerProfile = await clients.customer.from('seller_profiles').select('id').eq('id', userIds.seller).maybeSingle()
    const adminProfiles = await clients.admin.from('profiles').select('id').in('id', Object.values(userIds))

    expect(ownProfile.data?.role).toBe('customer')
    expect(otherProfile.data).toBeNull()
    expect(ownSellerProfile.data?.id).toBe(userIds.seller)
    expect(otherSellerProfile.data).toBeNull()
    expect(adminProfiles.data).toHaveLength(Object.keys(emails).length)
  })

  it('lets a Customer save an address but prevents another user from reading it', async () => {
    const saved = await clients.customer.from('customer_addresses').insert({
      user_id: userIds.customer,
      recipient_name: 'Local Test Customer',
      phone: '+1 555 0100',
      address_line1: '10 Local Test Street',
      city: 'Testville',
      region: 'CA',
      postal_code: '90000',
      country: 'US',
      is_default: true,
    }).select('id').single()
    if (saved.error) throw saved.error

    const ownAddress = await clients.customer.from('customer_addresses').select('id').eq('id', saved.data.id).single()
    const otherAddress = await clients.customerTwo.from('customer_addresses').select('id').eq('id', saved.data.id).maybeSingle()

    expect(ownAddress.data?.id).toBe(saved.data.id)
    expect(otherAddress.data).toBeNull()
  })

  it('allows only an Admin to review a pending Seller application', async () => {
    const denied = await clients.customer.rpc('review_seller_application', {
      p_seller_id: userIds.customerTwo,
      p_approved: true,
    })
    const approved = await clients.admin.rpc('review_seller_application', {
      p_seller_id: userIds.customerTwo,
      p_approved: true,
    })
    const reviewedProfile = await clients.admin.from('profiles').select('role').eq('id', userIds.customerTwo).single()
    const reviewedSeller = await clients.admin.from('seller_profiles').select('status').eq('id', userIds.customerTwo).single()

    expect(denied.error).not.toBeNull()
    expect(approved.error).toBeNull()
    expect(reviewedProfile.data?.role).toBe('seller')
    expect(reviewedSeller.data?.status).toBe('approved')
  })

  it('limits sellers to their own listings and lets admins see non-public drafts', async () => {
    const ownListing = await clients.seller.from('products').select('id').eq('id', productIds.inventory).single()
    const ownListingUpdate = await clients.seller.from('products').update({ inventory_count: 5 }).eq('id', productIds.inventory).select('id').single()
    const peerDraftForSeller = await clients.seller.from('products').select('id').eq('id', productIds.peerDraft).maybeSingle()
    const draftForCustomer = await clients.customer.from('products').select('id').eq('id', productIds.peerDraft).maybeSingle()
    const draftForAdmin = await clients.admin.from('products').select('id').eq('id', productIds.peerDraft).single()
    const unauthorizedUpdate = await clients.seller.from('products').update({ status: 'active' }).eq('id', productIds.peerDraft).select('id')

    expect(ownListing.data?.id).toBe(productIds.inventory)
    expect(ownListingUpdate.data?.id).toBe(productIds.inventory)
    expect(peerDraftForSeller.data).toBeNull()
    expect(draftForCustomer.data).toBeNull()
    expect(draftForAdmin.data?.id).toBe(productIds.peerDraft)
    expect(unauthorizedUpdate.data).toEqual([])
  })

  it('prevents customers from escalating their profile role or creating seller listings', async () => {
    const roleEscalation = await clients.customer.from('profiles').update({ role: 'admin' }).eq('id', userIds.customer)
    const forgedListing = await clients.customer.from('products').insert({
      seller_id: userIds.customer,
      category_id: categoryId,
      name: 'Unauthorized local listing',
      slug: 'unauthorized-local-listing',
      description: '',
      price: 1,
      currency: 'USD',
      inventory_count: 1,
    })

    expect(roleEscalation.error).not.toBeNull()
    expect(forgedListing.error).not.toBeNull()
  })

  it('allows the Admin role helper and keeps carts private between users', async () => {
    const adminCheck = await clients.admin.rpc('is_admin')
    const addItem = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 1 })
    const otherUsersCart = await clients.customerTwo.from('carts').select('id').eq('user_id', userIds.customer)

    expect(adminCheck.data).toBe(true)
    expect(addItem.error).toBeNull()
    expect(otherUsersCart.data).toEqual([])
  })
})

describe('local currency defaults and historical snapshots', () => {
  it('defaults new seller listings to NGN and rejects USD creation or implicit relabelling', async () => {
    const slug = `local-ngn-default-${crypto.randomUUID()}`
    let createdProductId: string | undefined

    try {
      const created = await clients.seller.from('products').insert({
        seller_id: userIds.seller,
        category_id: categoryId,
        name: 'Local NGN Default Test',
        slug,
        description: 'Local-only currency default test.',
        price: '10.25',
        inventory_count: 1,
      }).select('id,currency').single()
      if (created.error) throw created.error
      createdProductId = created.data.id
      expect(created.data.currency).toBe('NGN')

      const usdListing = await clients.seller.from('products').insert({
        seller_id: userIds.seller,
        category_id: categoryId,
        name: 'Local USD Rejection Test',
        slug: `${slug}-usd`,
        price: '10.25',
        currency: 'USD',
        inventory_count: 1,
      })
      const relabelExisting = await clients.seller.from('products').update({ currency: 'NGN' })
        .eq('id', productIds.inventory)
      const existing = await fixtureClient.from('products').select('currency')
        .eq('id', productIds.inventory).single()

      expect(usdListing.error).not.toBeNull()
      expect(relabelExisting.error).not.toBeNull()
      expect(existing.data?.currency).toBe('USD')
    } finally {
      if (createdProductId) {
        const { error } = await fixtureClient.from('products').delete().eq('id', createdProductId)
        if (error) throw error
      }
    }
  })

  it('preserves legacy USD order snapshots and blocks edits to historical money and quantities', async () => {
    const addressId = await addTestAddress(clients.customer, userIds.customer)
    const added = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 2 })
    if (added.error) throw added.error
    const reserved = await reserveCart(clients.customer, addressId, crypto.randomUUID())
    if (reserved.error) throw reserved.error

    const [order, item] = await Promise.all([
      fixtureClient.from('orders').select('currency,subtotal,shipping_total,total').eq('id', reserved.data).single(),
      fixtureClient.from('order_items').select('order_id,currency,quantity,unit_price').eq('order_id', reserved.data).single(),
    ])
    if (order.error) throw order.error
    if (item.error) throw item.error

    expect(order.data).toMatchObject({ currency: 'USD', subtotal: '25.00', shipping_total: '0.00', total: '25.00' })
    expect(item.data).toMatchObject({ currency: 'USD', quantity: 2, unit_price: '12.50' })

    const changedOrder = await fixtureClient.from('orders').update({ currency: 'NGN', total: '99.99' })
      .eq('id', reserved.data)
    const changedQuantity = await fixtureClient.from('order_items').update({ quantity: 3 })
      .eq('order_id', reserved.data)
    const changedUnitPrice = await fixtureClient.from('order_items').update({ unit_price: '99.99' })
      .eq('order_id', reserved.data)

    expect(changedOrder.error).not.toBeNull()
    expect(changedQuantity.error).not.toBeNull()
    expect(changedUnitPrice.error).not.toBeNull()
  })
})

describe('payment-free demo fulfillment security', () => {
  it('isolates seller queues, requires tracking, and advances only fulfillment state', async () => {
    const sellerItemId = '40000000-0000-4000-8000-000000000003'
    const peerItemId = '40000000-0000-4000-8000-000000000004'
    const orderId = '30000000-0000-4000-8000-000000000002'

    const [sellerQueue, peerQueue, buyerQueue] = await Promise.all([
      clients.seller.rpc('get_seller_demo_order_items'),
      clients.sellerPeer.rpc('get_seller_demo_order_items'),
      clients.customer.rpc('get_seller_demo_order_items'),
    ])
    expect(sellerQueue.error).toBeNull()
    expect(peerQueue.error).toBeNull()
    expect(sellerQueue.data?.map((item: { order_item_id: string }) => item.order_item_id)).toEqual([sellerItemId])
    expect(peerQueue.data?.map((item: { order_item_id: string }) => item.order_item_id)).toEqual([peerItemId])
    expect(buyerQueue.error).not.toBeNull()

    const [buyerMutation, peerMutation, missingTracking] = await Promise.all([
      clients.customer.rpc('advance_demo_order_fulfillment', { p_order_item_id: sellerItemId, p_next_status: 'shipped', p_tracking_carrier: 'Demo Post', p_tracking_number: 'LOCAL-123' }),
      clients.sellerPeer.rpc('advance_demo_order_fulfillment', { p_order_item_id: sellerItemId, p_next_status: 'shipped', p_tracking_carrier: 'Demo Post', p_tracking_number: 'LOCAL-123' }),
      clients.seller.rpc('advance_demo_order_fulfillment', { p_order_item_id: sellerItemId, p_next_status: 'shipped', p_tracking_carrier: null, p_tracking_number: null }),
    ])
    expect(buyerMutation.error).not.toBeNull()
    const directMutation = await clients.seller.from('order_items').update({ fulfillment_status: 'delivered', delivered_at: new Date().toISOString() }).eq('id', sellerItemId)
    expect(buyerMutation.error).not.toBeNull()
    expect(peerMutation.error).not.toBeNull()
    expect(missingTracking.error).not.toBeNull()
    expect(directMutation.error).not.toBeNull()

    const shipped = await clients.seller.rpc('advance_demo_order_fulfillment', {
      p_order_item_id: sellerItemId, p_next_status: 'shipped', p_tracking_carrier: 'Demo Post', p_tracking_number: 'LOCAL-123',
    })
    expect(shipped.error).toBeNull()
    const [buyerItem, order] = await Promise.all([
      clients.customer.from('order_items').select('fulfillment_status,tracking_carrier,tracking_number').eq('id', sellerItemId).single(),
      clients.customer.from('orders').select('status,is_demo').eq('id', orderId).single(),
    ])
    const [otherBuyerItem, otherBuyerOrder] = await Promise.all([
      clients.customerTwo.from('order_items').select('id').eq('id', sellerItemId).maybeSingle(),
      clients.customerTwo.from('orders').select('id').eq('id', orderId).maybeSingle(),
    ])
    expect(buyerItem.data).toMatchObject({ fulfillment_status: 'shipped', tracking_carrier: 'Demo Post', tracking_number: 'LOCAL-123' })
    expect(order.data).toMatchObject({ status: 'pending', is_demo: true })
    expect(otherBuyerItem.data).toBeNull()
    expect(otherBuyerOrder.data).toBeNull()

    const delivered = await clients.seller.rpc('advance_demo_order_fulfillment', { p_order_item_id: sellerItemId, p_next_status: 'delivered' })
    expect(delivered.error).toBeNull()
    const itemAfterDelivery = await clients.customer.from('order_items').select('fulfillment_status,delivered_at').eq('id', sellerItemId).single()
    expect(itemAfterDelivery.data?.fulfillment_status).toBe('delivered')
    expect(itemAfterDelivery.data?.delivered_at).not.toBeNull()

    const addressId = await addTestAddress(clients.customer, userIds.customer)
    const added = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 1 })
    expect(added.error).toBeNull()
    const reserved = await reserveCart(clients.customer, addressId, crypto.randomUUID())
    if (reserved.error) throw reserved.error
    const liveItem = await fixtureClient.from('order_items').select('id').eq('order_id', reserved.data).single()
    if (liveItem.error) throw liveItem.error
    const liveOrderMutation = await clients.seller.rpc('advance_demo_order_fulfillment', {
      p_order_item_id: liveItem.data.id, p_next_status: 'shipped', p_tracking_carrier: 'Demo Post', p_tracking_number: 'LOCAL-456',
    })
    expect(liveOrderMutation.error).not.toBeNull()
  })
})

describe('local inventory reservation behavior', () => {
  it('scopes order records to the Customer and Admin and line items to their Seller and Admin', async () => {
    const addressId = await addTestAddress(clients.customer, userIds.customer)
    const added = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 1 })
    expect(added.error).toBeNull()
    const reserved = await reserveCart(clients.customer, addressId, crypto.randomUUID())
    if (reserved.error) throw reserved.error

    const [ownOrder, otherCustomersOrder, sellersOrder, sellersLineItems, peersLineItems, adminsOrder, adminsLineItems] = await Promise.all([
      clients.customer.from('orders').select('id').eq('id', reserved.data).maybeSingle(),
      clients.customerTwo.from('orders').select('id').eq('id', reserved.data).maybeSingle(),
      clients.seller.from('orders').select('id').eq('id', reserved.data).maybeSingle(),
      clients.seller.from('order_items').select('id').eq('order_id', reserved.data),
      clients.sellerPeer.from('order_items').select('id').eq('order_id', reserved.data),
      clients.admin.from('orders').select('id').eq('id', reserved.data).maybeSingle(),
      clients.admin.from('order_items').select('id').eq('order_id', reserved.data),
    ])

    expect([ownOrder, otherCustomersOrder, sellersOrder, sellersLineItems, peersLineItems, adminsOrder, adminsLineItems].map((result) => result.error)).toEqual([
      null, null, null, null, null, null, null,
    ])
    expect(ownOrder.data?.id).toBe(reserved.data)
    expect(otherCustomersOrder.data).toBeNull()
    expect(sellersOrder.data).toBeNull()
    expect(sellersLineItems.data).toHaveLength(1)
    expect(peersLineItems.data).toEqual([])
    expect(adminsOrder.data?.id).toBe(reserved.data)
    expect(adminsLineItems.data).toHaveLength(1)
  })

  it('rejects a reservation that exceeds on-hand stock', async () => {
    const added = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 5 })
    expect(added.error).toBeNull()

    const { data: cart, error: cartError } = await fixtureClient.from('carts').select('id').eq('user_id', userIds.customer).single()
    if (cartError) throw cartError
    const { error: quantityError } = await fixtureClient.from('cart_items')
      .update({ quantity: 6 })
      .eq('cart_id', cart.id)
      .eq('product_id', productIds.inventory)
    if (quantityError) throw quantityError

    const addressId = await addTestAddress(clients.customer, userIds.customer)
    const result = await reserveCart(clients.customer, addressId, crypto.randomUUID())
    expect(result.error?.code).toBe('23514')
  })

  it('serializes simultaneous customers so their reservations cannot oversell stock', async () => {
    const [customerAddress, secondAddress] = await Promise.all([
      addTestAddress(clients.customer, userIds.customer),
      addTestAddress(clients.customerTwo, userIds.customerTwo),
    ])
    const [firstCart, secondCart] = await Promise.all([
      clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 4 }),
      clients.customerTwo.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 2 }),
    ])
    expect(firstCart.error).toBeNull()
    expect(secondCart.error).toBeNull()

    const results = await Promise.all([
      reserveCart(clients.customer, customerAddress, crypto.randomUUID()),
      reserveCart(clients.customerTwo, secondAddress, crypto.randomUUID()),
    ])
    expect(results.filter((result) => !result.error)).toHaveLength(1)
    expect(results.filter((result) => result.error?.code === '23514')).toHaveLength(1)

    const { data: product, error } = await fixtureClient.from('products')
      .select('inventory_count,reserved_count')
      .eq('id', productIds.inventory)
      .single()
    if (error) throw error
    expect(product.reserved_count).toBeGreaterThan(0)
    expect(product.reserved_count).toBeLessThanOrEqual(product.inventory_count)
  })

  it('expires unpaid reservations and makes their stock available again', async () => {
    const addressId = await addTestAddress(clients.customer, userIds.customer)
    const added = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 4 })
    expect(added.error).toBeNull()
    const reserved = await reserveCart(clients.customer, addressId, crypto.randomUUID())
    if (reserved.error) throw reserved.error

    const { data: reservedOrder, error: reservedOrderError } = await fixtureClient.from('orders')
      .select('created_at,reservation_expires_at')
      .eq('id', reserved.data)
      .single()
    if (reservedOrderError) throw reservedOrderError
    const reservationLifetime = Date.parse(reservedOrder.reservation_expires_at) - Date.parse(reservedOrder.created_at)
    expect(reservationLifetime).toBeGreaterThanOrEqual(14 * 60 * 1000 + 59 * 1000)
    expect(reservationLifetime).toBeLessThanOrEqual(15 * 60 * 1000 + 5 * 1000)

    const { error: forceExpiryError } = await fixtureClient.from('orders')
      .update({ reservation_expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq('id', reserved.data)
    if (forceExpiryError) throw forceExpiryError

    const [customerExpiry, sellerExpiry, adminExpiry] = await Promise.all([
      clients.customer.rpc('expire_inventory_reservations'),
      clients.seller.rpc('expire_inventory_reservations'),
      clients.admin.rpc('expire_inventory_reservations'),
    ])
    expect(customerExpiry.error).not.toBeNull()
    expect(sellerExpiry.error).not.toBeNull()
    expect(adminExpiry.error).not.toBeNull()

    const expired = await fixtureClient.rpc('expire_inventory_reservations')
    expect(expired.error).toBeNull()

    const { data: order, error: orderError } = await fixtureClient.from('orders')
      .select('status,inventory_reservation_state,reservation_closed_reason')
      .eq('id', reserved.data)
      .single()
    if (orderError) throw orderError
    expect(order).toMatchObject({ status: 'cancelled', inventory_reservation_state: 'released', reservation_closed_reason: 'expired' })

    const { data: product, error: productError } = await fixtureClient.from('products')
      .select('reserved_count')
      .eq('id', productIds.inventory)
      .single()
    if (productError) throw productError
    expect(product.reserved_count).toBe(0)

    const secondAddress = await addTestAddress(clients.customerTwo, userIds.customerTwo)
    const secondCart = await clients.customerTwo.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 5 })
    expect(secondCart.error).toBeNull()
    const availableAgain = await reserveCart(clients.customerTwo, secondAddress, crypto.randomUUID())
    expect(availableAgain.error).toBeNull()
  })

  it('releases stock on customer cancellation and treats repeated cancellation as idempotent', async () => {
    const addressId = await addTestAddress(clients.customer, userIds.customer)
    const added = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 3 })
    expect(added.error).toBeNull()
    const reserved = await reserveCart(clients.customer, addressId, crypto.randomUUID())
    if (reserved.error) throw reserved.error

    const cancellation = { p_order_id: reserved.data }
    const unauthorizedCancel = await clients.customerTwo.rpc('cancel_inventory_reservation', cancellation)
    const firstCancel = await clients.customer.rpc('cancel_inventory_reservation', cancellation)
    const repeatedCancel = await clients.customer.rpc('cancel_inventory_reservation', cancellation)
    expect(unauthorizedCancel.error).not.toBeNull()
    expect(firstCancel.error).toBeNull()
    expect(repeatedCancel.error).toBeNull()

    const { data: product, error } = await fixtureClient.from('products')
      .select('reserved_count')
      .eq('id', productIds.inventory)
      .single()
    if (error) throw error
    expect(product.reserved_count).toBe(0)
  })

  it('prevents one payment reference from completing two different reservations', async () => {
    const [customerAddress, secondAddress] = await Promise.all([
      addTestAddress(clients.customer, userIds.customer),
      addTestAddress(clients.customerTwo, userIds.customerTwo),
    ])
    const [firstCart, secondCart] = await Promise.all([
      clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 2 }),
      clients.customerTwo.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 2 }),
    ])
    expect(firstCart.error).toBeNull()
    expect(secondCart.error).toBeNull()

    const [firstReservation, secondReservation] = await Promise.all([
      reserveCart(clients.customer, customerAddress, crypto.randomUUID()),
      reserveCart(clients.customerTwo, secondAddress, crypto.randomUUID()),
    ])
    expect(firstReservation.error).toBeNull()
    expect(secondReservation.error).toBeNull()

    const sharedReference = 'local-payment-reference-collision'
    const outcomes = await Promise.all([
      fixtureClient.rpc('complete_inventory_reservation', {
        p_order_id: firstReservation.data,
        p_payment_reference: sharedReference,
      }),
      fixtureClient.rpc('complete_inventory_reservation', {
        p_order_id: secondReservation.data,
        p_payment_reference: sharedReference,
      }),
    ])
    expect(outcomes.map((outcome) => outcome.error)).toEqual([null, null])
    expect(outcomes.map((outcome) => outcome.data).sort()).toEqual([false, true])

    const { data: product, error: productError } = await fixtureClient.from('products')
      .select('inventory_count,reserved_count')
      .eq('id', productIds.inventory)
      .single()
    if (productError) throw productError
    expect(product).toMatchObject({ inventory_count: 3, reserved_count: 2 })
  })

  it('converts a reservation to a sale once and ignores duplicate payment callbacks', async () => {
    const addressId = await addTestAddress(clients.customer, userIds.customer)
    const added = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 3 })
    expect(added.error).toBeNull()
    const idempotencyKey = crypto.randomUUID()
    const reserved = await reserveCart(clients.customer, addressId, idempotencyKey)
    if (reserved.error) throw reserved.error

    const repeatedReservation = await reserveCart(clients.customer, addressId, idempotencyKey)
    expect(repeatedReservation.data).toBe(reserved.data)
    expect(repeatedReservation.error).toBeNull()

    const callback = { p_order_id: reserved.data, p_payment_reference: 'local-test-payment-reference' }
    const [customerCompletion, sellerCompletion, adminCompletion] = await Promise.all([
      clients.customer.rpc('complete_inventory_reservation', callback),
      clients.seller.rpc('complete_inventory_reservation', callback),
      clients.admin.rpc('complete_inventory_reservation', callback),
    ])
    expect(customerCompletion.error).not.toBeNull()
    expect(sellerCompletion.error).not.toBeNull()
    expect(adminCompletion.error).not.toBeNull()

    const [firstCompletion, repeatedCompletion] = await Promise.all([
      fixtureClient.rpc('complete_inventory_reservation', callback),
      fixtureClient.rpc('complete_inventory_reservation', callback),
    ])
    expect(firstCompletion.data).toBe(true)
    expect(repeatedCompletion.data).toBe(true)

    const { data: product, error: productError } = await fixtureClient.from('products')
      .select('inventory_count,reserved_count')
      .eq('id', productIds.inventory)
      .single()
    if (productError) throw productError
    expect(product).toMatchObject({ inventory_count: 2, reserved_count: 0 })

    const { data: order, error: orderError } = await fixtureClient.from('orders')
      .select('status,inventory_reservation_state,payment_reference')
      .eq('id', reserved.data)
      .single()
    if (orderError) throw orderError
    expect(order).toMatchObject({ status: 'paid', inventory_reservation_state: 'consumed', payment_reference: callback.p_payment_reference })
  })

  it('restricts payment attempts to their buyer and prevents browser writes', async () => {
    const payment = await reserveNgnPayment()
    const [ownAttempt, otherAttempt, forgedUpdate] = await Promise.all([
      clients.customer.from('payment_attempts').select('id,status').eq('id', payment.attemptId).single(),
      clients.customerTwo.from('payment_attempts').select('id').eq('id', payment.attemptId).maybeSingle(),
      clients.customer.from('payment_attempts').update({ status: 'succeeded' }).eq('id', payment.attemptId),
    ])

    expect(ownAttempt.data?.status).toBe('pending')
    expect(otherAttempt.data).toBeNull()
    expect(forgedUpdate.error).not.toBeNull()
  })

  it('settles a verified payment once and records duplicate webhook deliveries idempotently', async () => {
    const payment = await reserveNgnPayment()
    const callback = paymentResult({
      reference: payment.reference,
      amountKobo: payment.amountKobo,
      transactionId: '9007199254740993',
      status: 'success',
      eventType: 'charge.success',
    })
    const results = await Promise.all([
      fixtureClient.rpc('record_paystack_verification', callback),
      fixtureClient.rpc('record_paystack_verification', callback),
    ])
    expect(results.map((result) => result.data)).toEqual(['succeeded', 'succeeded'])
    expect(results.map((result) => result.error)).toEqual([null, null])

    const [attempt, order, product, event] = await Promise.all([
      fixtureClient.from('payment_attempts').select('status,provider_transaction_id').eq('id', payment.attemptId).single(),
      fixtureClient.from('orders').select('status,inventory_reservation_state,payment_reference').eq('id', payment.orderId).single(),
      fixtureClient.from('products').select('inventory_count,reserved_count').eq('id', productIds.inventory).single(),
      fixtureClient.from('paystack_webhook_events').select('delivery_count').eq('transaction_id', '9007199254740993').single(),
    ])
    expect(attempt.data).toMatchObject({ status: 'succeeded', provider_transaction_id: '9007199254740993' })
    expect(order.data).toMatchObject({ status: 'paid', inventory_reservation_state: 'consumed', payment_reference: payment.reference })
    expect(product.data).toMatchObject({ inventory_count: 4, reserved_count: 0 })
    expect(event.data?.delivery_count).toBe(2)
  })

  it('marks a reversed successful payment for review without restoring sold inventory', async () => {
    const payment = await reserveNgnPayment()
    const transactionId = '9007199254741100'
    const settled = await fixtureClient.rpc('record_paystack_verification', paymentResult({
      reference: payment.reference,
      amountKobo: payment.amountKobo,
      transactionId,
      status: 'success',
      eventType: 'charge.success',
    }))
    expect(settled.data).toBe('succeeded')

    const reversed = await fixtureClient.rpc('record_paystack_reversal', {
      p_reference: payment.reference,
      p_transaction_id: transactionId,
      p_paid_at: new Date().toISOString(),
      p_event_type: 'charge.failed',
    })
    const [order, product, attempt, event] = await Promise.all([
      fixtureClient.from('orders').select('status,inventory_reservation_state,payment_reference').eq('id', payment.orderId).single(),
      fixtureClient.from('products').select('inventory_count,reserved_count').eq('id', productIds.inventory).single(),
      fixtureClient.from('payment_attempts').select('status').eq('id', payment.attemptId).single(),
      fixtureClient.from('paystack_webhook_events').select('event_type').eq('event_type', 'charge.failed').eq('transaction_id', transactionId).single(),
    ])

    expect(reversed.data).toBe('refund_required')
    expect(order.data).toMatchObject({ status: 'paid', inventory_reservation_state: 'consumed', payment_reference: payment.reference })
    expect(product.data).toMatchObject({ inventory_count: 4, reserved_count: 0 })
    expect(attempt.data?.status).toBe('refund_required')
    expect(event.data?.event_type).toBe('charge.failed')
  })

  it('releases a failed payment reservation once and keeps the attempt failed', async () => {
    const payment = await reserveNgnPayment()
    const callback = paymentResult({
      reference: payment.reference,
      amountKobo: payment.amountKobo,
      transactionId: '9007199254740994',
      status: 'failed',
      eventType: 'charge.failed',
    })
    const first = await fixtureClient.rpc('record_paystack_verification', callback)
    const repeated = await fixtureClient.rpc('record_paystack_verification', callback)
    const [order, product, attempt] = await Promise.all([
      fixtureClient.from('orders').select('status,inventory_reservation_state').eq('id', payment.orderId).single(),
      fixtureClient.from('products').select('reserved_count').eq('id', productIds.inventory).single(),
      fixtureClient.from('payment_attempts').select('status').eq('id', payment.attemptId).single(),
    ])

    expect(first.data).toBe('failed')
    expect(repeated.data).toBe('failed')
    expect(order.data).toMatchObject({ status: 'cancelled', inventory_reservation_state: 'released' })
    expect(product.data?.reserved_count).toBe(0)
    expect(attempt.data?.status).toBe('failed')
  })

  it('marks late verified success for refund review without consuming expired inventory', async () => {
    const payment = await reserveNgnPayment()
    const { error: expiryError } = await fixtureClient.from('orders')
      .update({ reservation_expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq('id', payment.orderId)
    if (expiryError) throw expiryError

    const result = await fixtureClient.rpc('record_paystack_verification', paymentResult({
      reference: payment.reference,
      amountKobo: payment.amountKobo,
      transactionId: '9007199254740995',
      status: 'success',
    }))
    const [order, product, attempt] = await Promise.all([
      fixtureClient.from('orders').select('status,inventory_reservation_state,payment_reference').eq('id', payment.orderId).single(),
      fixtureClient.from('products').select('reserved_count,inventory_count').eq('id', productIds.inventory).single(),
      fixtureClient.from('payment_attempts').select('status').eq('id', payment.attemptId).single(),
    ])

    expect(result.data).toBe('refund_required')
    expect(order.data).toMatchObject({ status: 'cancelled', inventory_reservation_state: 'released', payment_reference: null })
    expect(product.data).toMatchObject({ inventory_count: 5, reserved_count: 0 })
    expect(attempt.data?.status).toBe('refund_required')
  })

  it('requires one provider transaction id per payment reference', async () => {
    const payment = await reserveNgnPayment()
    const pending = await fixtureClient.rpc('record_paystack_verification', paymentResult({
      reference: payment.reference,
      amountKobo: payment.amountKobo,
      transactionId: '9007199254740998',
      status: 'pending',
    }))
    const conflictingSuccess = await fixtureClient.rpc('record_paystack_verification', paymentResult({
      reference: payment.reference,
      amountKobo: payment.amountKobo,
      transactionId: '9007199254740999',
      status: 'success',
    }))
    const [order, product, attempt] = await Promise.all([
      fixtureClient.from('orders').select('status,inventory_reservation_state').eq('id', payment.orderId).single(),
      fixtureClient.from('products').select('inventory_count,reserved_count').eq('id', productIds.inventory).single(),
      fixtureClient.from('payment_attempts').select('status,provider_transaction_id').eq('id', payment.attemptId).single(),
    ])

    expect(pending.data).toBe('pending')
    expect(conflictingSuccess.data).toBe('refund_required')
    expect(order.data).toMatchObject({ status: 'cancelled', inventory_reservation_state: 'released' })
    expect(product.data).toMatchObject({ inventory_count: 5, reserved_count: 0 })
    expect(attempt.data).toMatchObject({ status: 'refund_required', provider_transaction_id: '9007199254740998' })
  })

  it('does not fulfill a successful transaction with the wrong amount', async () => {
    const payment = await reserveNgnPayment()
    const wrongAmount = (BigInt(payment.amountKobo) + BigInt(1)).toString()
    const result = await fixtureClient.rpc('record_paystack_verification', paymentResult({
      reference: payment.reference,
      amountKobo: wrongAmount,
      transactionId: '9007199254740996',
      status: 'success',
    }))
    const [order, product, attempt] = await Promise.all([
      fixtureClient.from('orders').select('status,inventory_reservation_state').eq('id', payment.orderId).single(),
      fixtureClient.from('products').select('inventory_count,reserved_count').eq('id', productIds.inventory).single(),
      fixtureClient.from('payment_attempts').select('status').eq('id', payment.attemptId).single(),
    ])

    expect(result.data).toBe('refund_required')
    expect(order.data).toMatchObject({ status: 'cancelled', inventory_reservation_state: 'released' })
    expect(product.data).toMatchObject({ inventory_count: 5, reserved_count: 0 })
    expect(attempt.data?.status).toBe('refund_required')
  })

  it('does not fulfill a successful transaction with a mismatched currency', async () => {
    const payment = await reserveNgnPayment()
    const result = await fixtureClient.rpc('record_paystack_verification', {
      ...paymentResult({
        reference: payment.reference,
        amountKobo: payment.amountKobo,
        transactionId: '9007199254740997',
        status: 'success',
      }),
      p_currency: 'USD',
    })
    const [order, product, attempt] = await Promise.all([
      fixtureClient.from('orders').select('status,inventory_reservation_state').eq('id', payment.orderId).single(),
      fixtureClient.from('products').select('inventory_count,reserved_count').eq('id', productIds.inventory).single(),
      fixtureClient.from('payment_attempts').select('status').eq('id', payment.attemptId).single(),
    ])

    expect(result.data).toBe('refund_required')
    expect(order.data).toMatchObject({ status: 'cancelled', inventory_reservation_state: 'released' })
    expect(product.data).toMatchObject({ inventory_count: 5, reserved_count: 0 })
    expect(attempt.data?.status).toBe('refund_required')
  })
})
