import { calculateCartTotals, formatMoney } from '@/lib/marketplace/money'

type Order = {
  id: string
  status: string
  currency: string
  subtotal: string
  shipping_total: string
  total: string
  created_at: string
  is_demo: boolean
}

type OrderItem = {
  id: string
  order_id: string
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
type PaymentAttempt = { order_id: string; status: string; created_at: string }

const fulfillmentSteps = ['processing', 'shipped', 'delivered'] as const

function FulfillmentTimeline({ item }: { item: OrderItem }) {
  const currentIndex = fulfillmentSteps.indexOf(item.fulfillment_status as typeof fulfillmentSteps[number])
  return <div className="order-item-fulfillment">
    <div className="order-item-fulfillment__heading"><span>Delivery</span><span className={`fulfillment-status fulfillment-status--${item.fulfillment_status}`}>{item.fulfillment_status === 'unfulfilled' ? 'not yet started' : item.fulfillment_status}</span></div>
    <ol className="fulfillment-timeline" aria-label={`Delivery progress for ${item.product_name}`}>
      {fulfillmentSteps.map((step, index) => <li className={index <= currentIndex ? 'fulfillment-timeline__step fulfillment-timeline__step--complete' : 'fulfillment-timeline__step'} key={step}>{step}</li>)}
    </ol>
    {item.tracking_number && <p className="order-item-fulfillment__tracking">{item.tracking_carrier}: <strong>{item.tracking_number}</strong>{item.shipped_at && <time dateTime={item.shipped_at}> · Shipped {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(item.shipped_at))}</time>}</p>}
    {item.delivered_at && <p className="order-item-fulfillment__tracking">Seller marked delivered {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(item.delivered_at))}.</p>}
  </div>
}

export function OrderHistory({ orders, items, payments }: { orders: Order[]; items: OrderItem[]; payments: PaymentAttempt[] }) {
  if (!orders.length) return <section className="account-panel order-history-empty">
    <p className="eyebrow">ORDER HISTORY</p><h2>No orders yet.</h2>
    <p className="account-muted">Your order history will appear here after your first order. Checkout remains paused pending local validation and explicit test-mode approval.</p>
  </section>

  const itemsByOrder = new Map<string, OrderItem[]>()
  const paymentByOrder = new Map(payments.map((payment) => [payment.order_id, payment]))
  for (const item of items) itemsByOrder.set(item.order_id, [...(itemsByOrder.get(item.order_id) ?? []), item])

  return <div className="order-history-list">{orders.map((order) => {
    const payment = paymentByOrder.get(order.id)
    const paymentLabel = order.is_demo
      ? 'Payment paused · local demo order'
      : payment?.status === 'refund_required'
        ? 'Refund review required'
        : payment?.status.replaceAll('_', ' ')
    return <article className="account-panel order-history-card" key={order.id}>
      <header className="order-history-card__header"><div><p className="eyebrow">{order.is_demo ? 'DEMO ORDER' : 'ORDER'} {order.id.slice(0, 8)}</p><time dateTime={order.created_at}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date(order.created_at))}</time></div><div className="order-history-card__statuses"><span className="role-pill">{order.status}</span>{paymentLabel && <span className="order-payment-status">{paymentLabel}</span>}</div></header>
      <ul className="order-history-items">{(itemsByOrder.get(order.id) ?? []).map((item) => <li className="order-history-item" key={item.id}>
        <div className="order-history-item__summary"><span>{item.product_name} <small>× {item.quantity}</small></span><strong>{item.currency === order.currency ? formatMoney(calculateCartTotals([{ currency: item.currency, price: item.unit_price, quantity: item.quantity }]), item.currency) : 'Currency mismatch'}</strong></div>
        <FulfillmentTimeline item={item} />
      </li>)}</ul>
      <dl className="order-history-totals"><div><dt>Subtotal</dt><dd>{formatMoney(order.subtotal, order.currency)}</dd></div><div><dt>Shipping</dt><dd>{formatMoney(order.shipping_total, order.currency)}</dd></div><div><dt>Total</dt><dd>{formatMoney(order.total, order.currency)}</dd></div></dl>
    </article>
  })}</div>
}
