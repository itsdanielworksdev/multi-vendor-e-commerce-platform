import { afterAll, beforeAll, describe, expect, it } from 'vitest'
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
let productIds: { inventory: string; peerDraft: string }

async function resetFixtureState() {
  const fixtureUsers = [userIds.customer, userIds.customerTwo, userIds.seller, userIds.sellerPeer, userIds.admin]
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
    fixtureClient.from('profiles').update({ role: 'customer' }).eq('id', userIds.customer),
    fixtureClient.from('profiles').update({ role: 'customer' }).eq('id', userIds.customerTwo),
    fixtureClient.from('profiles').update({ role: 'seller' }).eq('id', userIds.seller),
    fixtureClient.from('profiles').update({ role: 'seller' }).eq('id', userIds.sellerPeer),
    fixtureClient.from('profiles').update({ role: 'admin' }).eq('id', userIds.admin),
    fixtureClient.from('seller_profiles').update({ status: 'pending' }).eq('id', userIds.customerTwo),
    fixtureClient.from('seller_profiles').update({ status: 'approved' }).eq('id', userIds.seller),
    fixtureClient.from('seller_profiles').update({ status: 'approved' }).eq('id', userIds.sellerPeer),
    fixtureClient.from('products').update({ inventory_count: 5, status: 'active' }).eq('id', productIds.inventory),
    fixtureClient.from('products').update({ inventory_count: 3, status: 'draft' }).eq('id', productIds.peerDraft),
  ])

  const failed = results.find((result) => result.error)
  if (failed?.error) throw failed.error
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

  const [inventory, peerDraft] = await Promise.all([
    clients.customer.from('products').select('id').eq('slug', productSlug).single(),
    clients.admin.from('products').select('id').eq('slug', 'local-draft-permission-fixture').single(),
  ])
  if (inventory.error) throw inventory.error
  if (peerDraft.error) throw peerDraft.error
  productIds = { inventory: inventory.data.id, peerDraft: peerDraft.data.id }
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

describe('local inventory reservation behavior', () => {
  it('rejects a single cart quantity above available stock', async () => {
    const { error } = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 6 })
    expect(error).not.toBeNull()
  })

  it('prevents two authenticated customers from reserving more than total stock', async () => {
    const first = await clients.customer.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 4 })
    expect(first.error).toBeNull()

    const second = await clients.customerTwo.rpc('add_cart_item', { p_product_id: productIds.inventory, p_quantity: 2 })
    expect(second.error).not.toBeNull()
  })
})
