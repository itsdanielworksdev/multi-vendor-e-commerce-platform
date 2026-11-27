type Order = {
  id: string
  status: string
  currency: string
  subtotal: number
  shipping_total: number
  total: number
  created_at: string
}

type OrderItem = { id: string; order_id: string; product_name: string; quantity: number; unit_price: number }

function formatPrice(price: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(price))
  } catch {
    return `${currency} ${Number(price).toFixed(2)}`
  }
}

export function OrderHistory({ orders, items }: { orders: Order[]; items: OrderItem[] }) {
  if (!orders.length) return <section className="account-panel order-history-empty">
    <p className="eyebrow">ORDER HISTORY</p><h2>No orders yet.</h2>
    <p className="account-muted">Your order history will appear here after checkout is enabled. Paystack setup is still pending, so the marketplace does not place or charge orders yet.</p>
  </section>

  const itemsByOrder = new Map<string, OrderItem[]>()
  for (const item of items) itemsByOrder.set(item.order_id, [...(itemsByOrder.get(item.order_id) ?? []), item])

  return <div className="order-history-list">{orders.map((order) => <article className="account-panel order-history-card" key={order.id}>
    <header className="order-history-card__header"><div><p className="eyebrow">ORDER {order.id.slice(0, 8)}</p><time dateTime={order.created_at}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date(order.created_at))}</time></div><span className="role-pill">{order.status}</span></header>
    <ul className="order-history-items">{(itemsByOrder.get(order.id) ?? []).map((item) => <li key={item.id}><span>{item.product_name} <small>× {item.quantity}</small></span><strong>{formatPrice(item.unit_price * item.quantity, order.currency)}</strong></li>)}</ul>
    <dl className="order-history-totals"><div><dt>Subtotal</dt><dd>{formatPrice(order.subtotal, order.currency)}</dd></div><div><dt>Shipping</dt><dd>{formatPrice(order.shipping_total, order.currency)}</dd></div><div><dt>Total</dt><dd>{formatPrice(order.total, order.currency)}</dd></div></dl>
  </article>)}</div>
}
