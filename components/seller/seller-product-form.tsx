'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { createSellerProductAction, updateSellerProductAction } from '@/app/actions/seller-products'
import type { AuthActionState } from '@/components/auth/auth-form'

type CategoryOption = { id: string; name: string }
type SellerProduct = {
  id: string
  name: string
  description: string
  price: string
  currency: string
  inventory_count: number
  category_id: string
  status: 'draft' | 'active' | 'archived'
}

type SellerProductFormProps = {
  categories: CategoryOption[]
  product?: SellerProduct
}

export function SellerProductForm({ categories, product }: SellerProductFormProps) {
  const actionHandler = product ? updateSellerProductAction : createSellerProductAction
  const [state, formAction, pending] = useActionState<AuthActionState, FormData>(actionHandler, {})

  return <form action={formAction} className="account-form product-editor-form">
    {product && <input type="hidden" name="product_id" value={product.id} />}
    <label className="auth-field" htmlFor="product-name">Product name<input id="product-name" name="name" defaultValue={product?.name} maxLength={160} autoComplete="off" required /></label>
    <label className="auth-field" htmlFor="product-category">Category<select id="product-category" name="category_id" defaultValue={categories.some((category) => category.id === product?.category_id) ? product?.category_id : ''} required>
      <option value="" disabled>Choose a category</option>
      {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
    </select></label>
    <label className="auth-field" htmlFor="product-description">Description<textarea id="product-description" name="description" defaultValue={product?.description ?? ''} maxLength={10_000} rows={6} /></label>
    <div className="product-editor-form__row">
      <label className="auth-field" htmlFor="product-price">Price ({product?.currency === 'USD' ? 'USD — current listing currency' : '₦ NGN'})<input id="product-price" name="price" type="number" min="0" max="9999999999.99" step="0.01" defaultValue={product?.price ?? ''} aria-describedby="product-price-note" required /></label>
      <label className="auth-field" htmlFor="product-inventory">Inventory quantity<input id="product-inventory" name="inventory_count" type="number" min="0" max="2147483647" step="1" defaultValue={product?.inventory_count ?? 0} required /></label>
    </div>
    {product && <label className="auth-field" htmlFor="product-status">Listing status<select id="product-status" name="status" defaultValue={product.status}>
      <option value="draft">Draft</option><option value="active">Published</option><option value="archived">Archived</option>
    </select></label>}
    <p className="account-muted" id="product-price-note">{product?.currency === 'USD' ? 'This existing USD listing remains USD. Its price will not be converted or relabeled; use the existing currency when editing it.' : 'Prices are entered in Nigerian Naira (₦ NGN). Existing listings in other currencies are never converted automatically.'}</p>
    {!product && <p className="account-muted">New listings start as drafts. You can publish them after saving.</p>}
    {state.message && <p className={`auth-message auth-message--${state.kind ?? 'success'}`} role={state.kind === 'error' ? 'alert' : 'status'}>{state.message}</p>}
    <div className="product-editor-form__actions"><button className="button button--dark" type="submit" disabled={pending}>{pending ? 'Saving…' : product ? 'Save listing' : 'Create draft'}</button><Link className="text-link" href="/seller/products">Cancel</Link></div>
  </form>
}
