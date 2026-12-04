import { useMemo, useState } from 'react'
import { checkPush, type PushCheck } from './lib/api'
import type { Flow } from './Supplier'
import { useHandoff } from './Handoff'
import { BusyButton, Check, SecurityNote, Tip } from './ui'

const BASE = 'https://api.flxpoint.com'

/** One API call as a developer would see it: request line, status and body. */
function Call({ method, path, status, body }: { method: string; path: string; status?: number; body?: unknown }) {
  const ok = status != null && status < 300
  return (
    <div className="call">
      <div className="call-line"><span className={`verb ${method.toLowerCase()}`}>{method}</span><code>{path}</code>{status != null && <span className={`status ${ok ? 'ok' : 'bad'}`}>{status}</span>}</div>
      {body !== undefined && <pre className="code small">{typeof body === 'string' ? body : JSON.stringify(body, null, 2)}</pre>}
    </div>
  )
}

/** In a mix: `withOrders` is false when orders go out another way (the API only pushes stock),
 *  `withTracking` is false when tracking comes back another way (no POST /shipments to test). */
export function ApiPath({ flow, onBack, onDone, withOrders = true, withTracking = withOrders }: { flow: Flow; onBack: () => void; onDone: (n: number, frequency: string) => void; withOrders?: boolean; withTracking?: boolean }) {
  const { supplier } = flow
  const domain = supplier.email.split('@')[1]
  const handoff = useHandoff(flow, 'the API setup', { name: 'Alex Chen', email: `dev@${domain}` })
  const prefix = supplier.name.replace(/[^A-Z]/g, '').slice(0, 2) || 'SP'

  // 1. token, shown once
  const [token, setToken] = useState('')
  const [stored, setStored] = useState(false)

  // 2. push stock
  const sample = useMemo(() => JSON.stringify([
    { sku: `${prefix}-1001`, title: 'Cotton Throw Blanket', upc: '812345670101', cost: 18.5, msrp: 42, map: 39, quantity: 64 },
    { sku: `${prefix}-1002`, title: 'Linen Pillow Cover', upc: '812345670118', cost: '$9.25', msrp: 24, map: 22, quantity: '120' },
    { sku: `${prefix}-1003`, title: 'Stoneware Vase', upc: '812345670125', cost: 14, msrp: 36, map: 32, quantity: 0 },
  ], null, 2), [prefix])
  const fixed = sample.replace('"$9.25"', '9.25').replace('"120"', '120')
  const [body, setBody] = useState(sample)
  const [push, setPush] = useState<PushCheck | null>(null)
  const pushed = !!push && !push.error && push.results.every((r) => r.ok)
  const required = ['sku', 'quantity', ...(['cost', 'msrp', 'map'] as const).filter((f) => supplier.req.fields.includes(f === 'msrp' ? 'price' : f))]

  // 3. test order
  const firstSku = `${prefix}-1001`
  const fr = { id: 88231, fulfillmentRequestNumber: 'CL-TEST-FR-001', fulfillmentRequestStatus: 'Processing', acknowledgedAt: null as string | null, shippingAddress: { name: 'Test Shopper', addressLine1: '100 Harbor Way', city: 'Portland', stateCode: 'ME', postal: '04101', countryCode: 'US' }, fulfillmentRequestItems: [{ id: 501, sku: firstSku, quantity: 1, cost: 18.5 }] }
  const [polled, setPolled] = useState(false)
  const [acked, setAcked] = useState(false)

  // 4. shipment
  const [tracking, setTracking] = useState('1Z999AA10123456784')
  const [carrier, setCarrier] = useState('ups')
  const [shipSku, setShipSku] = useState(firstSku.toLowerCase())
  const [ship, setShip] = useState<{ status: number; body: unknown } | null>(null)
  const shipped = ship?.status === 201
  const tested = withTracking ? shipped : withOrders ? acked : pushed

  // 5. go live
  const [liveOk, setLiveOk] = useState(false)

  const sendShipment = () => {
    const errors: string[] = []
    if (tracking.trim().length < 8) errors.push('trackingNumber is required and looks too short.')
    if (shipSku !== firstSku) errors.push(`sku "${shipSku}" isn’t on this order. The order has "${firstSku}"; SKUs must match exactly, including capitals.`)
    setShip(errors.length
      ? { status: 400, body: { errors } }
      : { status: 201, body: { id: 77410, fulfillmentRequestId: fr.id, trackingNumber: tracking, carrier, method: `${carrier}_ground`, shipmentItems: [{ sku: shipSku, quantity: 1 }] } })
  }

  return (
    <section className="stack">
      <h1>Connect by API</h1>
      <p className="lede">Your developers connect straight to Flxpoint. Stock updates land the moment you push them, and you pick up Coastline’s orders by polling. The calls below are a safe test: they only touch test order CL-TEST-FR-001, and nothing ships or bills.</p>

      <div className="edi-track" aria-label="API setup progress">
        {([['Token', stored], ['Push stock', pushed], ...(withOrders ? [['Test order', acked]] : []), ...(withTracking ? [['Ship it', shipped]] : []), ['Go live', liveOk]] as [string, boolean][]).map(([label, done], i) => (
          <span key={label} className={done ? 'done' : ''}>{done ? <Check size={11} /> : i + 1} {label}</span>
        ))}
      </div>

      <div className="card stack">
        <div className="panel-title"><h2>1. Your API token</h2>{handoff.button}</div>
        {handoff.notice}
        {!handoff.waiting && (
          <>
            <p className="small-text">A source token for Coastline only. It can push inventory, read Coastline’s orders and send shipments, nothing else.</p>
            <div className="row">
              {['Inventory', 'Fulfillment requests', 'Shipments'].map((s) => <span key={s} className="chip locked">{s}</span>)}
            </div>
            <table className="data" style={{ fontSize: 14 }}>
              <tbody>
                <tr><td className="muted" style={{ width: 140 }}>Base URL</td><td><code>{BASE}</code></td></tr>
                <tr><td className="muted">Header <Tip text="Flxpoint’s API reference uses X-API-TOKEN. One of its help articles shows Authorization: Bearer instead; confirm with Flxpoint before go-live." /></td><td><code>X-API-TOKEN: {stored ? `flx_src_••••••••${token.slice(-4)}` : token || '(your token, created below)'}</code></td></tr>
                <tr><td className="muted">Rate limit</td><td>2 requests per second per token. Over that you get a 429 with a Retry-After header.</td></tr>
              </tbody>
            </table>
            {!token && <BusyButton className="btn" style={{ alignSelf: 'flex-start' }} busyText="Creating token…" ms={900} onClick={() => setToken(`flx_src_${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')}`)}>Create API token</BusyButton>}
            {token && !stored && (
              <div className="token-once">
                <p><b>Copy this now. It’s shown only once.</b> Put it in your secrets manager, not in code or email.</p>
                <div className="row"><code className="token">{token}</code><button className="btn secondary small" onClick={() => navigator.clipboard?.writeText(token)}>Copy</button></div>
                <button className="btn small" onClick={() => { setStored(true); handoff.handBack() }}>I’ve stored it</button>
              </div>
            )}
            {stored && <p className="ok-line"><Check size={14} /> Token stored. If it ever leaks, create a new one here and the old one stops working.</p>}
            <SecurityNote>Tokens are created on this page and never emailed. A real build would show who created each token and when it was last used.</SecurityNote>
          </>
        )}
      </div>

      {stored && (
        <div className="card stack">
          <div className="panel-title"><h2>2. Push your stock</h2>{pushed && <span className="pill ok">Accepted</span>}</div>
          <p className="small-text">Send products with <code>PUT /inventory/variants</code>, up to 50 per call. Coastline needs {required.join(', ')}. Edit the body and send it, like your code would.</p>
          <textarea className="code-edit" value={body} spellCheck={false} rows={14} onChange={(e) => { setBody(e.target.value); setPush(null) }} aria-label="Request body" />
          <div className="row">
            <BusyButton className="btn" busyText="PUT /inventory/variants…" ms={900} onClick={() => setPush(checkPush(body, required))}>Send test push</BusyButton>
            {((push && !pushed) || (body === fixed && !pushed)) && <button className="btn quiet small" disabled={body === fixed} onClick={() => { setBody(fixed); setPush(null) }}>{body === fixed ? 'Fixed: send it again' : 'Fix it for me (demo)'}</button>}
          </div>
          {push && (
            push.error ? <Call method="PUT" path="/inventory/variants" status={400} body={{ error: push.error }} /> : (
              <>
                <Call method="PUT" path="/inventory/variants" status={200} body={push.results.map((r) => r.ok ? { sku: r.sku, status: 'saved' } : { sku: r.sku, status: 'rejected', errors: r.errors })} />
                <ul className="exchange">
                  {push.results.map((r) => (
                    <li key={r.sku} className={r.ok ? 'ok' : 'bad'}>
                      <span className="ex-icon" aria-hidden="true">{r.ok ? <Check size={12} /> : '!'}</span>
                      <div><b>{r.sku}</b> {r.ok ? 'saved' : 'not saved'}{r.errors.map((e) => <span key={e} className="small-text">{e}</span>)}</div>
                    </li>
                  ))}
                </ul>
                {!pushed && <p className="err-line">Variants with errors weren’t saved. Fix them and send again; the good ones are safe to resend.</p>}
              </>
            )
          )}
        </div>
      )}

      {withOrders && pushed && (
        <div className="card stack">
          <div className="panel-title"><h2>3. Pick up a test order</h2>{acked && <span className="pill ok">Acknowledged</span>}</div>
          <p className="small-text">There are no webhooks: your code asks for new orders every 1 to 5 minutes. We’ve created test order <b>CL-TEST-FR-001</b> for one {firstSku}.</p>
          {!polled
            ? <BusyButton className="btn" style={{ alignSelf: 'flex-start' }} busyText="GET /fulfillment-requests…" ms={900} onClick={() => setPolled(true)}>Poll for new orders</BusyButton>
            : <Call method="GET" path="/fulfillment-requests?filterIsAcknowledged=false" status={200} body={[fr]} />}
          {polled && !acked && (
            <>
              <p className="small-text">Acknowledge each order once you’ve saved it. If you don’t, Flxpoint may send it to another supplier.</p>
              <BusyButton className="btn" style={{ alignSelf: 'flex-start' }} busyText="PATCH …/acknowledge" ms={700} onClick={() => setAcked(true)}>Acknowledge it</BusyButton>
            </>
          )}
          {acked && <Call method="PATCH" path={`/fulfillment-requests/${fr.id}/acknowledge`} status={200} body={{ id: fr.id, acknowledgedAt: new Date().toISOString().slice(0, 19) + 'Z' }} />}
        </div>
      )}

      {withTracking && acked && (
        <div className="card stack">
          <div className="panel-title"><h2>4. Send tracking</h2>{shipped && <span className="pill ok">Shipment created</span>}</div>
          <p className="small-text">When the order ships, <code>POST /shipments</code> with the tracking number and the items in the box. Coastline tells the shopper right away.</p>
          <div className="grid3">
            <label className="field">trackingNumber<input value={tracking} onChange={(e) => { setTracking(e.target.value); setShip(null) }} /></label>
            <label className="field">carrier<select value={carrier} onChange={(e) => setCarrier(e.target.value)}><option>ups</option><option>usps</option><option>fedex</option><option>dhl</option></select></label>
            <label className="field">shipmentItems[0].sku<input value={shipSku} onChange={(e) => { setShipSku(e.target.value); setShip(null) }} /></label>
          </div>
          <div className="row">
            <BusyButton className="btn" busyText="POST /shipments…" ms={900} onClick={sendShipment}>Send shipment</BusyButton>
            {ship?.status === 400 && <button className="btn quiet small" onClick={() => { setShipSku(firstSku); setShip(null) }}>Use {firstSku}</button>}
          </div>
          {ship && <Call method="POST" path="/shipments" status={ship.status} body={ship.body} />}
        </div>
      )}

      {tested && (
        <div className={`issue ${liveOk ? 'resolved' : 'check'}`}>
          <div className="row" style={{ justifyContent: 'space-between' }}><h3>{withTracking ? '5. Ready for live orders' : withOrders ? '4. Ready for live orders' : '3. Ready to go live'}</h3>{liveOk && <span className="pill ok">Confirmed</span>}</div>
          <p>{withOrders ? <>When Coastline approves, the same token starts seeing real orders. Push stock whenever it changes (at least {supplier.req.frequency.toLowerCase()}), poll for orders every few minutes with one poller, acknowledge each order within the hour, and cancel what you can’t ship instead of letting it sit.{!withTracking && ' Tracking comes back the way you chose in your mix, not by POST /shipments.'}</> : <>When Coastline approves, your pushes go live. Push stock whenever it changes, at least {supplier.req.frequency.toLowerCase()}. Orders and tracking go the way you chose in your mix, not through this token.</>}</p>
          {!liveOk && <button className="btn small" onClick={() => setLiveOk(true)}>Got it</button>}
        </div>
      )}

      <div className="footer-bar">
        <button className="btn quiet" onClick={onBack}>Back</button>
        <button className="btn" disabled={!liveOk} onClick={() => onDone(push!.results.length, 'As stock changes (API push)')}>Continue</button>
      </div>
      {handoff.modal}
    </section>
  )
}
