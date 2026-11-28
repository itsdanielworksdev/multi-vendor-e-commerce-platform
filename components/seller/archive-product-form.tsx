'use client'

import { useActionState, useState } from 'react'
import { archiveSellerProductAction } from '@/app/actions/seller-products'
import type { AuthActionState } from '@/components/auth/auth-form'

export function ArchiveProductForm({ productId, productName }: { productId: string; productName: string }) {
  const [confirming, setConfirming] = useState(false)
  const [state, formAction, pending] = useActionState<AuthActionState, FormData>(archiveSellerProductAction, {})

  if (state.kind === 'success') {
    return <span className="seller-product-archive__status" role="status">Archived</span>
  }

  return <form action={formAction} className="seller-product-archive">
    <input type="hidden" name="product_id" value={productId} />
    {confirming ? <div className="seller-product-archive__confirm" role="group" aria-label={`Confirm archiving ${productName}`}>
      <p>This hides the listing from shoppers without deleting its order history.</p>
      <div className="seller-product-archive__actions">
        <button className="button button--dark" type="submit" disabled={pending}>{pending ? 'Archiving…' : 'Confirm archive'}</button>
        <button className="seller-product-archive__cancel" type="button" onClick={() => setConfirming(false)} disabled={pending}>Cancel</button>
      </div>
    </div> : <button className="seller-product-archive__trigger" type="button" onClick={() => setConfirming(true)} aria-label={`Archive ${productName}`}>Archive</button>}
    {state.message && <p className="auth-message auth-message--error" role="alert">{state.message}</p>}
  </form>
}
