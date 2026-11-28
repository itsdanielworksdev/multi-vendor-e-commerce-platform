'use client'

import { MapPin } from 'lucide-react'
import Link from 'next/link'
import { useActionState } from 'react'
import { addCartItemAction, saveAddressAction, updateCartItemAction, removeCartItemAction } from '@/app/actions/cart'
import type { AuthActionState } from '@/components/auth/auth-form'

const initialState: AuthActionState = {}

export function AddToCartForm({ productId, inventory }: { productId: string; inventory: number }) {
  const [state, action, pending] = useActionState(addCartItemAction, initialState)
  return <form action={action} className="cart-add-form"><input type="hidden" name="product_id" value={productId} /><label className="auth-field">Quantity<select name="quantity" defaultValue="1" aria-label="Quantity" disabled={inventory < 1}>{Array.from({ length: Math.min(inventory, 10) }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label><button className="button button--dark product-detail-button" disabled={pending || inventory < 1}>{pending ? 'Adding…' : 'Add to bag'}</button>{state.message && <p className={`auth-message auth-message--${state.kind}`} role="status">{state.message} {state.kind === 'error' && state.message.includes('Sign in') && <Link href="/auth/login?next=/cart">Sign in</Link>}</p>}</form>
}

export function CartItemControls({ itemId, quantity, inventory }: { itemId: string; quantity: number; inventory: number }) {
  const [updateState, updateAction, updatePending] = useActionState(updateCartItemAction, initialState)
  const [removeState, removeAction, removePending] = useActionState(removeCartItemAction, initialState)
  return <div className="cart-item-controls">
    <form action={updateAction}>
      <input type="hidden" name="item_id" value={itemId} />
      <label className="sr-only" htmlFor={`quantity-${itemId}`}>Quantity</label>
      <select id={`quantity-${itemId}`} name="quantity" defaultValue={quantity} disabled={updatePending}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}>
        {Array.from({ length: Math.min(inventory, 100) }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
      </select>
    </form>
    <form action={removeAction}>
      <input type="hidden" name="item_id" value={itemId} />
      <button className="cart-remove" type="submit" disabled={removePending}>{removePending ? 'Removing…' : 'Remove'}</button>
    </form>
    {updateState.message && <p className={`auth-message auth-message--${updateState.kind}`} role={updateState.kind === 'error' ? 'alert' : 'status'}>{updateState.message}</p>}
    {removeState.message && <p className={`auth-message auth-message--${removeState.kind}`} role={removeState.kind === 'error' ? 'alert' : 'status'}>{removeState.message}</p>}
  </div>
}

type SavedAddress = { id: string; recipient_name: string; phone: string; address_line1: string; address_line2: string | null; city: string; region: string; postal_code: string; country: string; is_default: boolean }

export function AddressPicker({ addresses }: { addresses: SavedAddress[] }) {
  return <fieldset className="saved-addresses address-picker"><legend className="sr-only">Choose a delivery address</legend>{addresses.map((address, index) => <label className="saved-address" key={address.id}><input type="radio" name="delivery-address" value={address.id} defaultChecked={address.is_default || index === 0} /><MapPin className="address-picker__icon" size={17} aria-hidden="true" /><span><strong>{address.recipient_name}{address.is_default && <span className="default-label">Default</span>}</strong><span className="saved-address__text">{address.address_line1}{address.address_line2 ? `, ${address.address_line2}` : ''}<br />{address.city}, {address.region} {address.postal_code}<br />{address.country}<br />{address.phone}</span></span></label>)}</fieldset>
}

export function AddressForm() {
  const [state, action, pending] = useActionState(saveAddressAction, initialState)
  return <form action={action} className="account-form address-form">
    <label className="auth-field">Recipient name<input name="recipient_name" autoComplete="name" maxLength={160} required /></label>
    <label className="auth-field">Phone<input name="phone" type="tel" autoComplete="tel" maxLength={32} required /></label>
    <label className="auth-field">Address line 1<input name="address_line1" autoComplete="address-line1" maxLength={240} required /></label>
    <label className="auth-field">Address line 2 <span className="field-optional">Optional</span><input name="address_line2" autoComplete="address-line2" maxLength={240} /></label>
    <div className="address-form__row"><label className="auth-field">City<input name="city" autoComplete="address-level2" maxLength={120} required /></label><label className="auth-field">State / region<input name="region" autoComplete="address-level1" maxLength={120} required /></label></div>
    <div className="address-form__row"><label className="auth-field">Postal code<input name="postal_code" autoComplete="postal-code" maxLength={32} required /></label><label className="auth-field">Country<input name="country" autoComplete="country-name" maxLength={80} required /></label></div>
    {state.message && <p className={`auth-message auth-message--${state.kind}`} role="status">{state.message}</p>}
    <button className="button button--dark" disabled={pending}>{pending ? 'Saving…' : 'Save delivery address'}</button>
  </form>
}
