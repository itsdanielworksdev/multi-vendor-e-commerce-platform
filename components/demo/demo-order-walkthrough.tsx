'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft, ArrowRight, Check, PackageCheck, Truck } from 'lucide-react'
import { demoOrderSamples, type DemoFulfillmentStatus } from '@/lib/marketplace/demo-fixtures'
import { formatMoney } from '@/lib/marketplace/money'

const steps: DemoFulfillmentStatus[] = ['processing', 'shipped', 'delivered']

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium' }).format(new Date(value))
}

export function DemoOrderWalkthrough() {
  const [statuses, setStatuses] = useState<Record<string, DemoFulfillmentStatus>>(() => Object.fromEntries(
    demoOrderSamples.flatMap((order) => order.items.map((item) => [item.id, item.status])),
  ))

  function advance(itemId: string) {
    setStatuses((current) => {
      const currentStatus = current[itemId] ?? 'processing'
      const next = steps[Math.min(steps.indexOf(currentStatus) + 1, steps.length - 1)]
      return { ...current, [itemId]: next }
    })
  }

  return <main className="demo-orders-page">
    <header className="demo-orders-header">
      <Link className="wordmark" href="/"><span className="wordmark__mark">m.</span><span>marketplace</span></Link>
      <span className="demo-pill">DEMO EXPERIENCE</span>
      <Link className="demo-back-link" href="/"><ArrowLeft size={15} /> Back to the collection</Link>
    </header>
    <section className="demo-orders-intro">
      <p className="eyebrow"><span className="eyebrow-dot" /> SAMPLE CUSTOMER & SELLER JOURNEY</p>
      <h1>From good find<br />to <em>front door.</em></h1>
      <p>Explore fictional order records and a seller fulfillment flow. Nothing here is connected to a customer account, inventory, database, or payment.</p>
      <div className="demo-safety-note"><strong>DEMO ONLY</strong><span>All names, locations, products, tracking references, and order records are fictional. Fulfillment buttons change this page only and reset on refresh. Checkout and payments are disabled.</span></div>
    </section>

    <section className="demo-customer-orders" aria-labelledby="demo-customer-heading">
      <div className="demo-section-heading"><div><span className="demo-pill">DEMO CUSTOMER VIEW</span><h2 id="demo-customer-heading">Sample order timeline</h2></div><span>Fictional history</span></div>
      <div className="demo-order-list">{demoOrderSamples.map((order) => <article className="demo-order-card" key={order.id}>
        <header className="demo-order-card__header"><div><span className="demo-pill">DEMO ORDER</span><h3>{order.id}</h3><time dateTime={order.placed}>Placed {formatDate(order.placed)}</time></div><div className="demo-order-customer"><span>Sample customer</span><strong>{order.customer}</strong><small>{order.city}</small></div></header>
        <p className="demo-payment-note"><PackageCheck size={15} aria-hidden="true" /> {order.payment}</p>
        <ul className="demo-line-items">{order.items.map((item) => {
          const status = statuses[item.id] ?? item.status
          const statusIndex = steps.indexOf(status)
          const tracking = item.tracking ?? (status !== 'processing' ? `DEMO-LOCAL-${item.id.slice(-1).toUpperCase()}` : null)
          return <li className="demo-line-item" key={item.id}>
            <div className="demo-line-item__summary"><div><span className="demo-pill">DEMO ITEM</span><h4>{item.product}</h4><p>{item.seller} · quantity {item.quantity}</p></div><strong>{formatMoney(item.amount, 'NGN')}</strong></div>
            <div className="demo-timeline-block"><div className="demo-timeline-heading"><span>Delivery progress</span><span className={`demo-status demo-status--${status}`}>{status}</span></div>
              <ol className="demo-timeline" aria-label={`Demo delivery timeline for ${item.product}`}>{steps.map((step, index) => <li className={index <= statusIndex ? 'is-complete' : ''} key={step}><span className="demo-timeline-dot">{index < statusIndex ? <Check size={12} aria-hidden="true" /> : index === 1 ? <Truck size={12} aria-hidden="true" /> : <span>{index + 1}</span>}</span><span>{step}</span></li>)}</ol>
              {tracking && <p className="demo-tracking"><Truck size={14} aria-hidden="true" /> Sample tracking: <strong>{item.carrier ?? 'Demo Local Courier'}</strong> · {tracking}</p>}
              <p className="demo-last-update">Sample status updated {formatDate(item.updated)}</p>
            </div>
          </li>
        })}</ul>
      </article>)}</div>
    </section>

    <section className="demo-fulfillment" aria-labelledby="demo-fulfillment-heading">
      <div className="demo-section-heading"><div><span className="demo-pill">DEMO SELLER VIEW</span><h2 id="demo-fulfillment-heading">Fulfilment desk</h2></div><span>Temporary browser-only actions</span></div>
      <p className="demo-section-copy">See how a seller can move an item through processing, dispatch, and delivery. Sample data is hardcoded for this walkthrough; no server action or Supabase request runs here.</p>
      <div className="demo-fulfillment-list">{demoOrderSamples.flatMap((order) => order.items.map((item) => {
        const status = statuses[item.id] ?? item.status
        const canAdvance = status !== 'delivered'
        const tracking = item.tracking ?? (status !== 'processing' ? `DEMO-LOCAL-${item.id.slice(-1).toUpperCase()}` : null)
        return <article className="demo-fulfillment-card" key={item.id}>
          <div className="demo-fulfillment-card__top"><span className="demo-pill">DEMO ORDER {order.id}</span><span className={`demo-status demo-status--${status}`}>{status}</span></div>
          <h3>{item.product}</h3><p>{item.seller} · {order.customer} · {order.city}</p>
          {tracking && <p className="demo-tracking"><Truck size={14} aria-hidden="true" /> {item.carrier ?? 'Demo Local Courier'} · <strong>{tracking}</strong></p>}
          {canAdvance ? <button className="button button--dark demo-advance-button" type="button" onClick={() => advance(item.id)}>Advance demo to {steps[steps.indexOf(status) + 1]} <ArrowRight size={15} aria-hidden="true" /></button> : <p className="demo-delivered-note" role="status"><PackageCheck size={15} aria-hidden="true" /> Sample delivery complete · {formatDate(item.updated)}</p>}
          <ol className="demo-fulfillment-steps" aria-label={`Demo seller fulfillment status: ${status}`}>{steps.map((step, index) => <li className={index <= steps.indexOf(status) ? 'is-complete' : ''} key={step}>{step}</li>)}</ol>
        </article>
      }))}</div>
    </section>
    <footer className="demo-orders-footer"><span>DEMO DATA · Fictional and non-persistent</span><Link href="/">Return to MarketPlace</Link></footer>
  </main>
}
