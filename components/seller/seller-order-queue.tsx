'use client'

import { useActionState } from 'react'
import { advanceDemoFulfillmentAction } from '@/app/actions/seller-orders'
import type { AuthActionState } from '@/components/auth/auth-form'
import { formatMoney } from '@/lib/marketplace/money'

type SellerOrderItem = {
  order_id: string
  order_created_at: string
  order_status: string
  shipping_name: string
  shipping_address: Record<string, string | null>
  order_item_id: string
  product_name: string
  quantity: number
  unit_price: string
  currency: string
  fulfillment_status: 'unfulfilled' | 'processing' | 'shipped' | 'delivered'
  tracking_carrier: string | null
  tracking_number: string | null
  shipped_at: string | null
  delivered_at: string | null
}

function FulfillmentAction({ item }: { item: SellerOrderItem }) {
  const [state, formAction, pending] = useActionState<AuthActionState, FormData>(advanceDemoFulfillmentAction, {})

  if (item.fulfillment_status === 'delivered') return <p className="seller-order-item__complete" role="status">Marked delivered {item.delivered_at ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(item.delivered_at)) : ''}</p>

  return <form action={formAction} className="seller-order-item__form">
    <input type="hidden" name="order_item_id" value={item.order_item_id} />
    <input type="hidden" name="next_status" value={item.fulfillment_status === 'unfulfilled' ? 'processing' : item.fulfillment_status === 'shipped' ? 'delivered' : 'shipped'} />
    {item.fulfillment_status === 'shipped' ? <button className="button button--dark" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Mark delivered'}</button> : item.fulfillment_status === 'unfulfilled' ? <button className="button button--dark" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Start processing'}</button> : <>
      <label className="auth-field" htmlFor={`carrier-${item.order_item_id}`}>Carrier<input id={`carrier-${item.order_item_id}`} name="tracking_carrier" autoComplete="organization" maxLength={60} placeholder="e.g. Local courier" required /></label>
      <label className="auth-field" htmlFor={`tracking-${item.order_item_id}`}>Tracking reference<input id={`tracking-${item.order_item_id}`} name="tracking_number" maxLength={80} placeholder="Enter demo reference" required /></label>
      <button className="button button--dark" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Mark shipped'}</button>
    </>}
    {state.message && <p className={`auth-message auth-message--${state.kind ?? 'success'}`} role={state.kind === 'error' ? 'alert' : 'status'}>{state.message}</p>}
  </form>
}

export function SellerOrderQueue({ items, error }: { items: SellerOrderItem[]; error?: boolean }) {
  if (error) return <p className="auth-message auth-message--error" role="alert">We couldn&apos;t load the demo order queue. Confirm the local fulfillment migration has been applied, then refresh.</p>
  if (!items.length) return <section className="account-panel order-history-empty"><p className="eyebrow">SELLER ORDERS</p><h2>No demo orders yet.</h2><p className="account-muted">Demo orders assigned to your store will appear here. This workflow records fulfillment only and never takes payment.</p></section>

  const groupedOrders = new Map<string, SellerOrderItem[]>()
  for (const item of items) groupedOrders.set(item.order_id, [...(groupedOrders.get(item.order_id) ?? []), item])

  return <div className="seller-order-list">{Array.from(groupedOrders, ([orderId, orderItems]) => {
    const order = orderItems[0]
    return <section className="account-panel seller-order-card" key={orderId} aria-labelledby={`seller-order-${orderId}`}>
      <header className="seller-order-card__header"><div><p className="eyebrow">DEMO ORDER {orderId.slice(0, 8)}</p><h2 id={`seller-order-${orderId}`}>{order.shipping_name}</h2><time dateTime={order.order_created_at}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date(order.order_created_at))}</time></div><span className="role-pill">Payment paused</span></header>
      <p className="seller-order-card__address">{[order.shipping_address.address_line1, order.shipping_address.address_line2, order.shipping_address.city, order.shipping_address.region, order.shipping_address.postal_code, order.shipping_address.country].filter(Boolean).join(', ') || 'No demo delivery address provided'}</p>
      <ul className="seller-order-items">{orderItems.map((item) => <li className="seller-order-item" key={item.order_item_id}>
        <div className="seller-order-item__summary"><div><strong>{item.product_name}</strong><small>Quantity {item.quantity} · {formatMoney(item.unit_price, item.currency)} each</small></div><span className={`fulfillment-status fulfillment-status--${item.fulfillment_status}`}>{item.fulfillment_status}</span></div>
        {item.tracking_number && <p className="seller-order-item__tracking">{item.tracking_carrier}: <strong>{item.tracking_number}</strong></p>}
        <FulfillmentAction item={item} />
      </li>)}</ul>
      <p className="seller-order-card__notice">Demo fulfillment only. Updating delivery does not change payment status or charge a customer.</p>
    </section>
  })}</div>
}
