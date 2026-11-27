import { createServer } from 'node:http'

const port = Number(process.env.PORT || 54329)
const categoryRows = [
  { id: 'category-ceramics', name: 'Ceramics', slug: 'ceramics' },
  { id: 'category-textiles', name: 'Textiles', slug: 'textiles' },
]
const sellerRows = [
  { id: 'seller-studio', store_name: 'Studio North', biography: 'Small-batch objects made with care.' },
]
const catalogRows = [
  {
    id: 'product-cup', seller_id: 'seller-studio', category_id: 'category-ceramics', name: 'Stoneware Cup', slug: 'stoneware-cup',
    description: 'A hand-finished cup.', price: '24.00', currency: 'NGN', inventory_count: 8, image_url: '/product-ceramics.png', created_at: '2026-11-25T12:00:00.000Z',
  },
  {
    id: 'product-tote', seller_id: 'seller-studio', category_id: 'category-textiles', name: 'Market Tote', slug: 'market-tote',
    description: 'A sturdy everyday tote.', price: '18.00', currency: 'NGN', inventory_count: 12, image_url: '/product-tote.png', created_at: '2026-11-26T12:00:00.000Z',
  },
]
let emptyCatalog = false

function sendJson(response, status, body, headers = {}) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers })
  response.end(JSON.stringify(body))
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || '/', `http://127.0.0.1:${port}`)
  if (request.method === 'OPTIONS') {
    response.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' })
    response.end()
    return
  }
  if (url.pathname === '/health') return sendJson(response, 200, { ok: true })
  if (url.pathname === '/__test/fixtures' && request.method === 'POST') {
    let body = ''
    for await (const chunk of request) body += chunk
    emptyCatalog = JSON.parse(body || '{}').empty === true
    return sendJson(response, 200, { ok: true })
  }
  if (url.pathname === '/auth/v1/user') return sendJson(response, 401, { message: 'No test session', code: 'session_not_found' })
  if (url.pathname === '/rest/v1/products') {
    const requestedSlug = url.searchParams.get('slug')?.replace(/^eq\./, '')
    const rows = emptyCatalog ? [] : catalogRows.filter((product) => !requestedSlug || product.slug === requestedSlug)
    return sendJson(response, 200, rows, { 'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}`, 'access-control-allow-origin': '*' })
  }
  if (url.pathname === '/rest/v1/categories') {
    const requestedId = url.searchParams.get('id')?.replace(/^eq\./, '')
    const rows = categoryRows.filter((category) => !requestedId || category.id === requestedId)
    return sendJson(response, 200, rows, { 'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}`, 'access-control-allow-origin': '*' })
  }
  if (url.pathname === '/rest/v1/rpc/get_public_seller_profiles') return sendJson(response, 200, sellerRows, { 'access-control-allow-origin': '*' })
  return sendJson(response, 404, { message: 'Unmocked Supabase endpoint', path: url.pathname })
})

server.listen(port, '127.0.0.1')
