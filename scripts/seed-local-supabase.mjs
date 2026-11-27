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
  const profile = await supabase.from('profiles').update({ role: account.role, display_name: account.displayName }).eq('id', user.id)
  if (profile.error) throw profile.error

  if (account.storeName) {
    const seller = await supabase.from('seller_profiles').upsert({
      id: user.id,
      store_name: account.storeName,
      biography: 'Local-only fixture for marketplace permission tests.',
      status: account.sellerStatus ?? 'approved',
    }, { onConflict: 'id' })
    if (seller.error) throw seller.error
  }

  return user
}

const users = {}
for (const account of accounts) users[account.email] = await ensureAccount(account)

const category = await supabase.from('categories').upsert({
  id: '10000000-0000-4000-8000-000000000001',
  name: 'Local Test Goods',
  slug: 'local-test-goods',
  description: 'Seeded only into the local Supabase stack.',
  is_active: true,
  position: 0,
}, { onConflict: 'slug' }).select('id').single()
if (category.error) throw category.error

const products = [
  {
    seller_id: users['seller@marketplace.local.test'].id,
    category_id: category.data.id,
    name: 'Local Inventory Test Item',
    slug: 'local-inventory-test-item',
    description: 'Five units for authenticated inventory and reservation tests.',
    price: 12.5,
    currency: 'USD',
    inventory_count: 5,
    status: 'active',
  },
  {
    seller_id: users['seller-peer@marketplace.local.test'].id,
    category_id: category.data.id,
    name: 'Local Draft Permission Fixture',
    slug: 'local-draft-permission-fixture',
    description: 'A draft listing used to test seller isolation.',
    price: 18,
    currency: 'USD',
    inventory_count: 3,
    status: 'draft',
  },
]

for (const product of products) {
  const result = await supabase.from('products').upsert(product, { onConflict: 'slug' })
  if (result.error) throw result.error
}

console.log('Seeded local-only Customer, second Customer, Seller, peer Seller, Admin, and product fixtures.')
console.log(`Local-only test password for all accounts: ${password}`)
console.log('Never reuse these credentials outside the local test stack.')
