'use client'

import { useActionState } from 'react'
import { createCategoryAction, moderateProductAction, updateCategoryAction } from '@/app/actions/admin-marketplace'
import type { AuthActionState } from '@/components/auth/auth-form'
import { formatMoney } from '@/lib/marketplace/money'

type Category = { id: string; name: string; slug: string; description: string; position: number; is_active: boolean }
type Product = { id: string; name: string; slug: string; seller_name: string; category_name: string; price: string; currency: string; inventory_count: number; status: 'draft' | 'active' | 'archived' }
type Order = { id: string; buyer_id: string; status: string; currency: string; total: string; created_at: string; is_demo: boolean }
type FulfillmentItem = { id: string; order_id: string; product_name: string; fulfillment_status: string; tracking_carrier: string | null; tracking_number: string | null }

function CategoryCreateForm() {
  const [state, formAction, pending] = useActionState<AuthActionState, FormData>(createCategoryAction, {})
  return <form action={formAction} className="account-form admin-category-create">
    <label className="auth-field" htmlFor="new-category-name">Category name<input id="new-category-name" name="name" maxLength={80} required /></label>
    <label className="auth-field" htmlFor="new-category-description">Description<textarea id="new-category-description" name="description" maxLength={500} rows={3} /></label>
    <label className="auth-field" htmlFor="new-category-position">Display position<input id="new-category-position" name="position" type="number" min="0" max="999999" step="1" defaultValue="100" required /></label>
    {state.message && <p className={`auth-message auth-message--${state.kind ?? 'success'}`} role={state.kind === 'error' ? 'alert' : 'status'}>{state.message}</p>}
    <button className="button button--dark" type="submit" disabled={pending}>{pending ? 'Creating…' : 'Create category'}</button>
  </form>
}

function CategoryEditor({ category }: { category: Category }) {
  const [state, formAction, pending] = useActionState<AuthActionState, FormData>(updateCategoryAction, {})
  return <form action={formAction} className="admin-category-row">
    <input type="hidden" name="category_id" value={category.id} />
    <label className="auth-field" htmlFor={`category-name-${category.id}`}>Name<input id={`category-name-${category.id}`} name="name" maxLength={80} defaultValue={category.name} required /></label>
    <label className="auth-field" htmlFor={`category-description-${category.id}`}>Description<textarea id={`category-description-${category.id}`} name="description" maxLength={500} rows={2} defaultValue={category.description} /></label>
    <div className="admin-category-row__controls">
      <label className="auth-field" htmlFor={`category-position-${category.id}`}>Position<input id={`category-position-${category.id}`} name="position" type="number" min="0" max="999999" step="1" defaultValue={category.position} required /></label>
      <label className="auth-field" htmlFor={`category-active-${category.id}`}>Visibility<select id={`category-active-${category.id}`} name="is_active" defaultValue={String(category.is_active)}><option value="true">Active</option><option value="false">Hidden</option></select></label>
      <button className="button button--dark" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
    </div>
    <div className="admin-category-row__meta"><span>/{category.slug}</span>{state.message && <span className={`auth-message auth-message--${state.kind ?? 'success'}`} role={state.kind === 'error' ? 'alert' : 'status'}>{state.message}</span>}</div>
  </form>
}

function ProductEditor({ product }: { product: Product }) {
  const [state, formAction, pending] = useActionState<AuthActionState, FormData>(moderateProductAction, {})
  return <form action={formAction} className="admin-product-row">
    <input type="hidden" name="product_id" value={product.id} />
    <div className="admin-product-row__identity"><strong>{product.name}</strong><span>{product.seller_name} · {product.category_name}</span><small>{formatMoney(product.price, product.currency)} · /{product.slug}</small></div>
    <div className="admin-product-row__controls">
      <label className="auth-field" htmlFor={`product-stock-${product.id}`}>Inventory<input id={`product-stock-${product.id}`} name="inventory_count" type="number" min="0" max="2147483647" step="1" defaultValue={product.inventory_count} required /></label>
      <label className="auth-field" htmlFor={`product-status-${product.id}`}>Status<select id={`product-status-${product.id}`} name="status" defaultValue={product.status}><option value="draft">Draft</option><option value="active">Published</option><option value="archived">Archived</option></select></label>
      <button className="button button--dark" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
    </div>
    {state.message && <p className={`auth-message auth-message--${state.kind ?? 'success'}`} role={state.kind === 'error' ? 'alert' : 'status'}>{state.message}</p>}
  </form>
}

export function AdminMarketplaceManager({ categories, products, orders, fulfillmentItems }: { categories: Category[]; products: Product[]; orders: Order[]; fulfillmentItems: FulfillmentItem[] }) {
  const fulfillmentByOrder = new Map<string, FulfillmentItem[]>()
  for (const item of fulfillmentItems) fulfillmentByOrder.set(item.order_id, [...(fulfillmentByOrder.get(item.order_id) ?? []), item])

  return <div className="admin-console admin-marketplace-manager">
    <section className="account-panel" aria-labelledby="admin-categories-title">
      <p className="eyebrow">CATALOG STRUCTURE</p><h2 id="admin-categories-title">Categories</h2>
      <p className="account-muted">Hidden categories stay attached to their products, preserving existing catalog records and links.</p>
      <CategoryCreateForm />
      {categories.length ? <div className="admin-category-list">{categories.map((category) => <CategoryEditor key={category.id} category={category} />)}</div> : <p className="account-muted">No categories have been added yet.</p>}
    </section>
    <section className="account-panel" aria-labelledby="admin-products-title">
      <p className="eyebrow">LISTING REVIEW</p><h2 id="admin-products-title">Products and inventory</h2>
      <p className="account-muted">Publishing is limited to approved sellers and active categories. Stock and listing status are updated through the protected admin action.</p>
      {products.length ? <div className="admin-product-list">{products.map((product) => <ProductEditor key={product.id} product={product} />)}</div> : <p className="account-muted">No products are in the catalog yet.</p>}
    </section>
    <section className="account-panel" aria-labelledby="admin-orders-title">
      <p className="eyebrow">ORDER VISIBILITY</p><h2 id="admin-orders-title">Recent orders</h2>
      {orders.length ? <div className="admin-order-list">{orders.map((order) => <article className="admin-order-row" key={order.id}>
        <div><strong>Order {order.id.slice(0, 8)}{order.is_demo ? ' · Local demo' : ''}</strong><small>Buyer {order.buyer_id.slice(0, 8)} · {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(order.created_at))}</small>{(fulfillmentByOrder.get(order.id) ?? []).map((item) => <small key={item.id}>{item.product_name} · {item.fulfillment_status}{item.tracking_number ? ` · ${item.tracking_carrier}: ${item.tracking_number}` : ''}</small>)}</div>
        <div><span className="role-pill">{order.status}</span><strong>{formatMoney(order.total, order.currency)}</strong></div>
      </article>)}</div> : <p className="account-muted">No orders are recorded yet. Checkout and payment remain disabled until the Paystack stage is completed.</p>}
    </section>
  </div>
}
