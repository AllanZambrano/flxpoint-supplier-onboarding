import { useState } from 'react'
import type { Flow } from './Supplier'
import { ApiPath } from './Api'
import { EdiPath } from './Edi'
import { FilesPath } from './Files'
import { ShopifyPath } from './Shopify'
import { WAYS, WAY_LABEL, blocked, connections, settle, type JobKey, type Mix } from './lib/mix'

const JOBS: [JobKey, string, string][] = [
  ['catalog', 'Your catalog', 'Product names, SKUs, UPCs, cost and retail price. Read once, then nightly.'],
  ['stock', 'Price and quantity', 'What changes during the day. Faster here means fewer oversold orders.'],
  ['orders', 'Coastline’s orders', 'How each order reaches you, with the shopper’s address.'],
  ['tracking', 'Tracking back', 'How Coastline learns an order shipped.'],
]

const NOUN: Record<JobKey, string> = { catalog: 'your catalog', stock: 'price and quantity', orders: 'Coastline’s orders', tracking: 'tracking back' }

const COMMON: [string, Mix][] = [
  ['Stock by API, tracking by emailed file', { catalog: 'api', stock: 'api', orders: 'api', tracking: 'email' }],
  ['Catalog file, stock by API', { catalog: 'files', stock: 'api', orders: 'files', tracking: 'files' }],
  ['Catalog file, stock and orders by EDI', { catalog: 'files', stock: 'edi', orders: 'edi', tracking: 'edi' }],
  ['Shopify, orders by email', { catalog: 'shopify', stock: 'shopify', orders: 'email', tracking: 'web' }],
]

/** Mixed: one way per job, then each connection the mix needs is set up with its own setup, one after another. */
export function MixedPath({ flow, onBack, onDone, initial }: { flow: Flow; onBack: () => void; onDone: (n: number, frequency: string, mix: Mix) => void; initial?: Mix | null }) {
  const [mix, setMix] = useState<Mix>(initial ?? COMMON[0][1])
  const [note, setNote] = useState('')
  const [at, setAt] = useState(-1) // -1 = choosing the mix, otherwise the connection being set up
  const [reached, setReached] = useState(-1)
  const [got, setGot] = useState<{ n: number; frequency: string }>({ n: 0, frequency: flow.supplier.req.frequency })
  const steps = connections(mix)
  const open = (i: number) => { setAt(i); setReached((r) => Math.max(r, i)) }

  const done = (way: (typeof steps)[number], i: number) => (n: number, frequency?: string) => {
    // Product count comes from the catalog connection; frequency from the one that carries stock.
    const next = { n: way === mix.catalog ? n : got.n, frequency: way === mix.stock && frequency ? frequency : got.frequency }
    setGot(next)
    if (i + 1 < steps.length) { open(i + 1); flow.notify(`${WAY_LABEL[way]} is set up. Next: ${WAY_LABEL[steps[i + 1]]}.`) }
    else onDone(next.n, next.frequency, mix)
  }

  // Connections already opened stay mounted (just hidden), so going back keeps an upload or a token.
  const setupsView = steps.map((way, i) => i > reached ? null : (
    <div key={way} className="stack" hidden={i !== at}>
      <div className="banner mix-banner">
        <span>Mixed setup · connection {i + 1} of {steps.length}: <b>{WAY_LABEL[way]}</b>{way === mix.catalog && way === mix.stock ? ' for your catalog and stock' : way === mix.catalog ? ' for your catalog' : ' for price and quantity'}</span>
        <button className="btn quiet small" onClick={() => setAt(-1)}>Change the mix</button>
      </div>
      {way === 'shopify' && <ShopifyPath flow={flow} onBack={() => setAt(i - 1)} onDone={(n) => done(way, i)(n)} stockBy={mix.stock !== 'shopify' ? WAY_LABEL[mix.stock] : undefined} />}
      {way === 'files' && <FilesPath flow={flow} onBack={() => setAt(i - 1)} onDone={done(way, i)} stockBy={mix.stock !== 'files' ? WAY_LABEL[mix.stock] : undefined} />}
      {way === 'api' && <ApiPath flow={flow} onBack={() => setAt(i - 1)} onDone={done(way, i)} withOrders={mix.orders === 'api'} withTracking={mix.tracking === 'api'} />}
      {way === 'edi' && <EdiPath flow={flow} onBack={() => setAt(i - 1)} onDone={done(way, i)} withOrders={mix.orders === 'edi'} withTracking={mix.tracking === 'edi'} catalogElsewhere />}
    </div>
  ))

  const pick = (job: JobKey, way: Mix[JobKey]) => {
    const next = settle({ ...mix, [job]: way })
    // Say when a change pushed another job off a way it can no longer use, instead of moving it silently.
    const moved = (Object.keys(next) as JobKey[]).filter((j) => j !== job && next[j] !== mix[j])
    setNote(moved.length ? `${moved.map((j) => NOUN[j]).join(' and ').replace(/^./, (c) => c.toUpperCase())} moved to ${WAY_LABEL[next[moved[0]]]}, since ${WAY_LABEL[mix[moved[0]]]} isn’t connected in this mix any more.` : '')
    setMix(next)
  }

  return (
    <>
    {setupsView}
    <section className="stack" hidden={at >= 0}>
      <h1>Mix and match</h1>
      <p className="lede">Pick how each job connects. Each job uses one way, so two systems never fight over the same order.</p>

      <div className="row">
        <span className="small-text muted">Common mixes:</span>
        {COMMON.map(([label, m]) => (
          <button key={label} className="chip" aria-pressed={JSON.stringify(m) === JSON.stringify(mix)} onClick={() => { setMix(m); setNote('') }}>{label}</button>
        ))}
      </div>

      <div className="card mix-plan">
        {JOBS.map(([job, title, what]) => (
          <div key={job} className="mix-row">
            <div><b>{title}</b><span className="small-text muted">{what}</span></div>
            <div className="row" role="radiogroup" aria-label={title}>
              {WAYS[job].map((w) => {
                const why = blocked(job, w, mix)
                // A blocked way stays focusable, so keyboard and screen-reader users hear why it can't be picked.
                const tipId = `why-${job}-${w}`
                return (
                  <span key={w} className="tipwrap">
                    <button className="chip" role="radio" aria-checked={mix[job] === w} aria-disabled={!!why || undefined} aria-describedby={why ? tipId : undefined} onClick={() => !why && pick(job, w)}>{WAY_LABEL[w]}</button>
                    {why && <span role="tooltip" id={tipId} className="tip wide">{why}</span>}
                  </span>
                )
              })}
            </div>
          </div>
        ))}
        {note && <p className="small-text mix-note" role="status">{note}</p>}
      </div>

      <div className="card stack">
        <div className="panel-title"><h2>What you’ll set up</h2><span className="pill">{steps.length} connection{steps.length > 1 ? 's' : ''}</span></div>
        <ol className="mix-steps">
          {steps.map((w) => (
            <li key={w}><b>{WAY_LABEL[w]}</b> for {(['catalog', 'stock', 'orders', 'tracking'] as JobKey[]).filter((j) => mix[j] === w).map((j) => NOUN[j]).join(', ').replace(/, ([^,]*)$/, ' and $1')}</li>
          ))}
          {(['orders', 'tracking'] as JobKey[]).filter((j) => !steps.includes(mix[j] as never)).map((j) => (
            <li key={j}><b>{WAY_LABEL[mix[j]]}</b> for {j === 'orders' ? 'Coastline’s orders' : 'tracking back'}: nothing to connect, you’ll confirm it on the orders step</li>
          ))}
        </ol>
        {steps.length === 1 && mix.orders === steps[0] && mix.tracking === steps[0] && <p className="small-text muted">Everything uses {WAY_LABEL[steps[0]]}, so this is the same as the {WAY_LABEL[steps[0]]} setup.</p>}
      </div>

      <div className="footer-bar">
        <button className="btn quiet" onClick={onBack}>Back</button>
        <button className="btn" onClick={() => open(0)}>{reached >= 0 ? `Continue setting up ${WAY_LABEL[steps[Math.min(reached, steps.length - 1)]]}` : `Set up ${WAY_LABEL[steps[0]]}`}</button>
      </div>
    </section>
    </>
  )
}
