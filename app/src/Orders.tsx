import { useState } from 'react'
import type { PathKey, Supplier } from './lib/data'
import { Check, download } from './ui'
import { AUTO, mixOf, trackingInbox, type Mix } from './lib/mix'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const CARRIERS = ['USPS', 'UPS', 'FedEx', 'DHL']

/** Longest an order can wait for the next ship day, in business days. */
export function worstWait(shipDays: number[]) {
  const d = [...shipDays].sort((a, b) => a - b)
  if (!d.length) return Infinity
  return Math.max(...d.map((x, i) => (i + 1 < d.length ? d[i + 1] - x : d[0] + 5 - x)))
}

export function OrdersStep({ setup, supplier, onBack, onDone }: { setup: PathKey | Mix; supplier: Supplier; onBack: () => void; onDone: (o: { orders: string; tracking: string; shipping: string; ways: Pick<Mix, 'orders' | 'tracking'> }) => void }) {
  const m = typeof setup === 'string' ? mixOf(setup) : setup
  // A connection fixes how orders (or tracking) move, so the supplier only confirms; otherwise they choose file, email or web.
  const oAuto = AUTO(m.orders), tAuto = AUTO(m.tracking)
  const mixed = typeof setup !== 'string'
  const [orders, setOrders] = useState(m.orders === 'email' ? 'email' : 'folder')
  const [tracking, setTracking] = useState(m.tracking === 'web' ? 'web' : m.tracking === 'email' ? 'email' : 'folder')
  const [okOrders, setOkOrders] = useState(false)
  const [okTracking, setOkTracking] = useState(false)
  const [carriers, setCarriers] = useState<string[]>([])
  const [days, setDays] = useState<number[]>([])
  const wait = worstWait(days)
  const limit = supplier.req.handlingDays
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])

  const ORDERS = { api: 'Your code polls GET /fulfillment-requests and acknowledges each one', edi: 'An 850 purchase order in /out, checked hourly', shopify: 'Created in your Shopify admin, tagged "Coastline Living"' } as Record<string, string>
  const TRACKING = { api: 'Your code sends POST /shipments when an order ships', edi: 'Your 856 ship notice in /in, read hourly', shopify: 'Automatic when you mark an order fulfilled in Shopify' } as Record<string, string>
  const ordersText = ORDERS[m.orders] ?? (orders === 'folder' ? 'A file in your /orders folder, every hour' : 'Emailed to you as each order comes in')
  const trackingText = TRACKING[m.tracking] ?? (tracking === 'folder' ? 'You drop a tracking file in /tracking; we read it every hour' : tracking === 'email' ? `You email a tracking file to ${trackingInbox(supplier.id)}; we read it as it arrives` : 'You add tracking on a Coastline web page')
  const ready = (!oAuto || okOrders) && (!tAuto || okTracking) && carriers.length > 0 && days.length > 0 && wait <= limit

  return (
    <section className="stack">
      <h1>Orders and shipping</h1>
      <p className="lede">How Coastline's orders get to you, and how we'll know they shipped.</p>

      {m.orders === 'api' && <Confirm done={okOrders} onConfirm={() => setOkOrders(true)} title="Your code picks up Coastline's orders"
        body="Poll /fulfillment-requests every few minutes and acknowledge each order once it's saved. Ship to the address on the order, not to Coastline." />}
      {m.orders === 'edi' && <Confirm done={okOrders} onConfirm={() => setOkOrders(true)} title="Coastline's orders arrive as 850s in /out"
        body="One 850 per order, ship-to address included. Answer each with a 997 right away and an 855 within 24 hours. Ship to the address on the order, not to Coastline." />}
      {m.orders === 'shopify' && <Confirm done={okOrders} onConfirm={() => setOkOrders(true)} title="Coastline's orders show up in your Shopify admin"
        body='Like any other order, tagged "Coastline Living". Ship them the way you already do. Ship to the address on the order, not to Coastline.' />}
      {!oAuto && (
        <div className="card stack">
          <h2>Getting Coastline's orders</h2>
          {mixed ? <p className="small-text muted">You chose {orders === 'email' ? 'email' : 'a file'} for orders on the previous step. You can still change it here.</p> : null}
          <div className="choices two">
            <button className="choice" aria-pressed={orders === 'folder'} onClick={() => setOrders('folder')}><b>A file in our folder</b><span>New orders land in /orders every hour.</span></button>
            <button className="choice" aria-pressed={orders === 'email'} onClick={() => setOrders('email')}><b>By email</b><span>One email per order, to your orders inbox.</span></button>
          </div>
          {orders === 'folder' && <p className="small-text muted">Columns: Order ID, SKU, Quantity, Ship-to name, Address, City, State, ZIP, Ship method.</p>}
        </div>
      )}

      {m.tracking === 'api' && <Confirm done={okTracking} onConfirm={() => setOkTracking(true)} title="Your code sends tracking with POST /shipments"
        body="As soon as an order ships, send the tracking number, carrier and items. Coastline tells the shopper automatically. If you can't ship something, cancel it instead of letting it sit." />}
      {m.tracking === 'edi' && <Confirm done={okTracking} onConfirm={() => setOkTracking(true)} title="Tracking goes back as an 856"
        body="Drop an 856 ship notice in /in when the order ships, with carrier and tracking number, then the 810 invoice within 24 hours. Coastline tells the shopper automatically." />}
      {m.tracking === 'shopify' && <Confirm done={okTracking} onConfirm={() => setOkTracking(true)} title="Marking an order fulfilled is all you do"
        body="When you mark it fulfilled and add the tracking number, Coastline gets the tracking automatically and tells the shopper. Nothing to email." />}
      {!tAuto && (
        <div className="card stack">
          <h2>Sending tracking back</h2>
          <div className="choices three">
            <button className="choice" aria-pressed={tracking === 'folder'} onClick={() => setTracking('folder')}><b>A tracking file in our folder</b><span>Drop it in /tracking. We read it every hour.</span></button>
            <button className="choice" aria-pressed={tracking === 'email'} onClick={() => setTracking('email')}><b>Email us a tracking file</b><span>Attach the file to an email. No folder to log in to.</span></button>
            <button className="choice" aria-pressed={tracking === 'web'} onClick={() => setTracking('web')}><b>Type it on a web page</b><span>For a handful of orders a day.</span></button>
          </div>
          {tracking === 'email' && (
            <div className="stack" style={{ gap: 6 }}>
              <p className="small-text">Send to <code>{trackingInbox(supplier.id)}</code> <button className="btn quiet small" onClick={() => navigator.clipboard?.writeText(trackingInbox(supplier.id))}>Copy</button></p>
              <p className="small-text muted">Attach a CSV or Excel file with the same columns as the template. Send it from {supplier.email} or another contact you listed; mail from anyone else is ignored, so a stranger can’t mark Coastline’s orders shipped.</p>
            </div>
          )}
          {(tracking === 'folder' || tracking === 'email') && (
            <p className="small-text muted">Columns: Order ID, Tracking number, Carrier, Ship date.{' '}
              <button className="btn quiet small" onClick={() => download('coastline-tracking-template.csv', 'Order ID,Tracking number,Carrier,Ship date\nCL-100231,9400111899223344556677,USPS,2026-12-04\n')}>Download the tracking template</button>
            </p>
          )}
        </div>
      )}

      <div className="card stack">
        <h2>Shipping</h2>
        <div>
          <p style={{ fontWeight: 600, marginBottom: 8 }}>Which carriers do you use?</p>
          <div className="row">{CARRIERS.map((c) => <button key={c} className="chip" aria-pressed={carriers.includes(c)} onClick={() => setCarriers((l) => toggle(l, c))}>{c}</button>)}</div>
        </div>
        <div>
          <p style={{ fontWeight: 600, marginBottom: 8 }}>Which days do you ship?</p>
          <div className="row">{DAYS.map((d, i) => <button key={d} className="chip" aria-pressed={days.includes(i)} onClick={() => setDays((l) => toggle(l, i))}>{d}</button>)}</div>
        </div>
        {days.length > 0 && (
          wait <= limit
            ? <p className="ok-line">An order can wait up to {wait} business day{wait > 1 ? 's' : ''} to ship. That's within Coastline's {limit}.</p>
            : <p className="err-line" role="alert">An order could wait {wait} business days to ship, and Coastline asks for {limit}. Add a ship day to get there.</p>
        )}
      </div>

      <div className="footer-bar">
        <button className="btn quiet" onClick={onBack}>Back</button>
        <button className="btn" disabled={!ready} onClick={() => onDone({ ways: { orders: oAuto ? m.orders : orders === 'email' ? 'email' : 'files', tracking: tAuto ? m.tracking : tracking === 'web' ? 'web' : tracking === 'email' ? 'email' : 'files' }, orders: ordersText, tracking: trackingText, shipping: `${carriers.join(', ')}, ships ${[...days].sort((a, b) => a - b).map((d) => DAYS[d]).join(', ')} (within ${wait} business day${wait > 1 ? 's' : ''})` })}>Confirm and continue</button>
      </div>
    </section>
  )
}

function Confirm({ title, body, done, onConfirm }: { title: string; body: string; done: boolean; onConfirm: () => void }) {
  return (
    <div className={`issue ${done ? 'resolved' : 'check'}`}>
      <div className="row" style={{ justifyContent: 'space-between' }}><h3>{title}</h3>{done && <span className="pill ok">Confirmed</span>}</div>
      <p>{body}</p>
      {done ? <p className="ok-line small-text" style={{ minHeight: 30 }}><Check size={12} /> Confirmed</p> : <button className="btn small" onClick={onConfirm}>Got it</button>}
    </div>
  )
}
