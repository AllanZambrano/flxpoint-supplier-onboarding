import { useEffect, useRef, useState } from 'react'
import type { JobSummary, PathKey } from './lib/data'
import { Check, Spinner } from './ui'
import { mixOf, type Mix, type Way } from './lib/mix'

/** The four jobs a connected source runs. `flx` is the matching Flxpoint job name, shown for the retailer's ops team. */
export interface Job extends JobSummary {
  key: string
  flx: string
  what: string
  test: string
}

export function jobsFor(setup: PathKey | Mix, frequency: string, products: number, ordersHow?: string, trackingHow?: string, sheet = false): Job[] {
  const m = typeof setup === 'string' ? mixOf(setup) : setup
  const catalogHow = { shopify: 'From your Shopify store', api: 'You push with PUT /inventory/variants', edi: 'Your 846 in /in, plus the catalog file', files: sheet ? 'From your Google Sheet' : 'From the newest file in your folder' } as Record<Way, string>
  const stockHow = { ...catalogHow, api: 'You push changes with PUT /inventory/variants', edi: 'Your 846 inventory advice in /in' } as Record<Way, string>
  const o = m.orders, t = m.tracking
  return [
    {
      key: 'catalog', name: 'Catalog import', flx: 'Get Inventory (Primary)',
      what: 'Product names, SKUs, UPCs, cost and retail price',
      how: catalogHow[m.catalog], when: m.catalog === 'api' ? 'Now, then whenever you push' : 'Once now, then every night',
      test: `Imported ${products} products`,
    },
    {
      key: 'stock', name: 'Price and quantity updates', flx: 'Get Inventory (Secondary)',
      what: 'Your price to Coastline and units you can ship',
      how: stockHow[m.stock], when: m.stock === 'api' ? 'As stock changes (API push)' : frequency,
      test: `Read ${products} prices and quantities`,
    },
    {
      key: 'orders', name: 'Orders out', flx: 'Send Fulfillment Requests',
      what: 'Each Coastline order, with the shopper’s address',
      how: ordersHow ?? (o === 'shopify' ? 'Created in your Shopify admin' : o === 'email' ? 'Emailed to you as each order comes in' : 'A file in your /orders folder'),
      when: o === 'shopify' || o === 'email' ? 'As soon as a shopper orders' : o === 'api' ? 'Every few minutes (you poll)' : 'Every hour',
      test: o === 'shopify' ? 'Test order CL-TEST-001 showed up in your Shopify admin' : o === 'api' ? 'Your poller picked up and acknowledged CL-TEST-FR-001' : o === 'edi' ? 'Test 850 CL-TEST-850-001 landed in /out; your 997 and 855 came back' : o === 'email' ? 'Test order CL-TEST-001 reached your orders inbox' : 'Test order CL-TEST-001 landed in /orders',
    },
    {
      key: 'tracking', name: 'Tracking back', flx: 'Get Shipments',
      what: 'Carrier and tracking number for each order',
      how: trackingHow ?? (t === 'shopify' ? 'When you mark an order fulfilled' : t === 'web' ? 'You type it on a Coastline web page' : t === 'email' ? 'Your tracking file, emailed to Coastline' : 'Your file in /tracking'),
      when: t === 'shopify' ? 'Within minutes of fulfilling' : t === 'api' || t === 'web' || t === 'email' ? 'As soon as you send it' : 'Every hour',
      test: t === 'api' ? 'POST /shipments for CL-TEST-FR-001 brought tracking back' : t === 'edi' ? 'Your 856 for CL-TEST-850-001 brought tracking back' : t === 'email' ? `Your tracking address accepted a test file for ${o === 'api' ? 'CL-TEST-FR-001' : 'CL-TEST-001'} from your listed contact` : `Tracking for ${o === 'api' ? 'CL-TEST-FR-001' : 'CL-TEST-001'} came back to Coastline`,
    },
  ]
}

/** Lists the four jobs and runs a mocked test of each, in order. */
export function JobsCard({ jobs, tested, onTested }: { jobs: Job[]; tested: boolean; onTested: () => void }) {
  const [running, setRunning] = useState(-1) // -1 not started, jobs.length = all done
  const done = useRef(onTested)
  done.current = onTested
  const shown = tested ? jobs.length : running

  useEffect(() => {
    if (running < 0 || running >= jobs.length) return
    const t = setTimeout(() => {
      setRunning(running + 1)
      if (running + 1 === jobs.length) done.current()
    }, 900)
    return () => clearTimeout(t)
  }, [running, jobs.length])

  return (
    <div className="card stack">
      <div className="panel-title">
        <h2>The 4 jobs Coastline will run</h2>
        {tested ? <span className="pill ok">All 4 tested</span> : <span className="pill warn">Not tested yet</span>}
      </div>
      <div className="jobs">
        {jobs.map((j, i) => {
          const state = i < shown ? 'ok' : i === shown ? 'now' : 'wait'
          return (
            <div key={j.key} className={`job ${state}`}>
              <div className="job-head">
                <h3>{j.name}</h3>
              </div>
              <p className="muted small-text">{j.what}</p>
              <dl>
                <dt>How</dt><dd>{j.how}</dd>
                <dt>When</dt><dd>{j.when}</dd>
              </dl>
              <p className="job-test" aria-live="polite">
                {state === 'ok' && <><span className="tick"><Check /></span>{j.test}</>}
                {state === 'now' && <><Spinner />Testing…</>}
              </p>
            </div>
          )
        })}
      </div>
      {!tested && (
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <p className="small-text muted" style={{ maxWidth: '58ch' }}>We send one test order through all four jobs and cancel it right after. Nothing ships and nothing is charged.</p>
          <button className="btn" disabled={running >= 0} onClick={() => setRunning(0)}>
            {running >= 0 ? <span className="busy"><Spinner />Testing {Math.min(running + 1, jobs.length)} of {jobs.length}…</span> : 'Test all 4 jobs'}
          </button>
        </div>
      )}
    </div>
  )
}
