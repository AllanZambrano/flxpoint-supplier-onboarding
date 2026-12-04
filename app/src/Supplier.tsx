import { sentMail, type Mail } from './lib/mail'
import { HelpPanel } from './Help'
import { EdiPath } from './Edi'
import { ApiPath } from './Api'
import { useEffect, useRef, useState } from 'react'
import { PATHS, type Business, type PathKey, type Supplier } from './lib/data'
import { FIELDS } from './lib/feed'
import { FilesPath } from './Files'
import { ShopifyPath } from './Shopify'
import { MixedPath } from './Mixed'
import { BusinessCard } from './Business'
import { mixOf, type Mix } from './lib/mix'
import { OrdersStep } from './Orders'
import { JobsCard, jobsFor } from './Jobs'
import { BusyButton, Check, SecurityNote, Spinner, Tip } from './ui'

type Contact = { name: string; email: string }
type Contacts = { orders: Contact; billing: Contact }
const CONTACT_ROLES: [keyof Contacts, string][] = [['orders', 'Orders and shipping'], ['billing', 'Invoices and payments']]
const validEmail = (e: string) => /.+@.+\..+/.test(e)

const STEPS = ['Welcome', 'How you run your shop', 'Your products', 'Orders and shipping', 'Review and send']

export interface Flow {
  supplier: Supplier
  actingAs: string
  setActingAs: (n: string) => void
  update: (id: string, patch: Partial<Supplier>) => void
  notify: (t: string) => void
  mail: (m: Mail | Mail[]) => void
}

export function SupplierFlow({ supplier, update, notify, mail, openGuide }: Omit<Flow, 'actingAs' | 'setActingAs'> & { openGuide: (section?: string) => void }) {
  const [step, setStep] = useState(1)
  const mainRef = useRef<HTMLElement>(null) // the step column scrolls on its own; the frame stays put
  const [maxStep, setMaxStep] = useState(1)
  const [path, setPath] = useState<PathKey | undefined>()
  const [products, setProducts] = useState(0)
  const [orders, setOrders] = useState<{ orders: string; tracking: string; shipping: string; ways: Pick<Mix, 'orders' | 'tracking'> } | null>(null)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [finishedAt, setFinishedAt] = useState<number | null>(null)
  const [actingAs, setActingAs] = useState(supplier.contact.replace(/ \(.*\)/, ''))
  const [, tick] = useState(0)
  const [saving, setSaving] = useState('')
  const [frequency, setFrequency] = useState('')
  const [mix, setMix] = useState<Mix | null>(null)
  const [where, setWhere] = useState('')
  const [business, setBusiness] = useState<Partial<Business>>({})
  const businessDone = !!business.terms && !!business.w9 && !!business.returns
  const setup = path === 'mixed' && mix ? mix : path
  const [jobsTested, setJobsTested] = useState(false)
  const me = { name: supplier.contact.replace(/ \(.*\)/, ''), email: supplier.email }
  const [contacts, setContacts] = useState<Contacts>({ orders: me, billing: me })

  useEffect(() => {
    if (!startedAt || finishedAt) return
    const t = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [startedAt, finishedAt])

  // a short save between steps, like a real round trip to the server
  const go = (n: number, nextMix = mix) => {
    setSaving(n > step ? 'Saving your answers' : 'Loading')
    setTimeout(() => {
      setSaving('')
      setStep(n)
      setMaxStep((m) => Math.max(m, n))
      update(supplier.id, { step: n, status: 'in progress', waitingOn: actingAs, lastActivity: 'Active just now', stalled: false, nudged: false, path, mix: path === 'mixed' ? nextMix ?? undefined : undefined })
      mainRef.current?.scrollTo(0, 0)
      window.scrollTo(0, 0)
    }, n > step ? 700 : 350)
  }

  const elapsed = startedAt ? Math.floor(((finishedAt ?? Date.now()) - startedAt) / 1000) : 0
  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`
  const spoken = `${Math.floor(elapsed / 60)} min ${elapsed % 60} sec`
  const flow: Flow = { supplier, actingAs, setActingAs, update, notify, mail }
  // A colleague's link from the demo inbox opens this setup as them.
  useEffect(() => {
    const f = (e: Event) => { const d = (e as CustomEvent<{ supplierId: string; as: string }>).detail; if (d.supplierId === supplier.id) setActingAs(d.as) }
    window.addEventListener('coastline:act-as', f)
    return () => window.removeEventListener('coastline:act-as', f)
  }, [supplier.id])
  const sent = step === 6
  // What was finally chosen per job: the connection's ways plus the orders and tracking picks from step 4.
  const final: Mix | null = setup && orders ? { ...(typeof setup === 'string' ? mixOf(setup) : setup), ...orders.ways } : null
  const jobs = final && orders ? jobsFor(final, frequency || supplier.req.frequency, products, orders.orders, orders.tracking) : []

  return (
    <div className="shell">
      <aside className="rail">
        <div>
          <p className="muted small-text">Setting up</p>
          <h2>{supplier.name}</h2>
        </div>
        <div className="done-wrap">
          <h3>Done when Coastline has</h3>
          <ul className="done-list">
            <li className={products ? 'done' : ''}><span className="mark">{products > 0 && <Check />}</span><span>Your products, prices and stock{products ? ` (${products})` : ''}</span></li>
            <li className={orders ? 'done' : ''}><span className="mark">{orders && <Check />}</span><span>How you get Coastline's orders</span></li>
            <li className={orders ? 'done' : ''}><span className="mark">{orders && <Check />}</span><span>How tracking gets back to Coastline</span></li>
          </ul>
        </div>
        <nav aria-label="Steps">
          <ol className="steps">
            {STEPS.map((label, i) => {
              const n = i + 1
              return (
                <li key={label}>
                  <button className={n === step ? 'current' : n < maxStep || n <= maxStep ? 'past' : ''} disabled={n > maxStep || sent} onClick={() => go(n)} aria-current={n === step ? 'step' : undefined}>
                    <span className="n">{n}</span>{label}
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>
        <div className="clock">
          <b>{clock}</b>
          <span>{finishedAt ? 'Your total time' : startedAt ? 'Your time so far' : 'Starts when you begin'}</span>
        </div>
      </aside>

      <main className="main" ref={mainRef}>
        <div className="main-grid">
        <div className={`main-inner ${saving ? 'is-saving' : ''}`}>
          {saving && <><div className="saving-bar" aria-hidden="true" /><div className="saving-label" role="status"><Spinner />{saving}…</div></>}
          {actingAs !== supplier.contact.replace(/ \(.*\)/, '') && !sent && (
            <div className="banner">You're {actingAs}. {supplier.contact.replace(/ \(.*\)/, '')} asked you to help {supplier.name} with one step. Everything else stays with them.</div>
          )}

          {step === 1 && <Welcome supplier={supplier} contacts={contacts} setContacts={setContacts} onStart={() => { setStartedAt((t) => t ?? Date.now()); go(2) }} />}

          {step === 2 && (
            <section className="stack">
              <h1>How do you run your shop today?</h1>
              <p className="lede">Pick what's closest. You won't need anything technical unless you choose it.</p>
              <div className="choices">
                {PATHS.map((p) => (
                  <button key={p.key} className="choice" aria-pressed={path === p.key} onClick={() => setPath(p.key)}>
                    <b>{p.title}</b><span>{p.body}</span>
                  </button>
                ))}
              </div>
              <div className="footer-bar">
                <button className="btn quiet" onClick={() => go(1)}>Back</button>
                <button className="btn" disabled={!path} onClick={() => go(3)}>Continue</button>
              </div>
            </section>
          )}

          {step === 3 && path === 'shopify' && <ShopifyPath flow={flow} onBack={() => go(2)} onDone={(n) => { setProducts(n); go(4) }} />}
          {step === 3 && path === 'files' && <FilesPath flow={flow} onBack={() => go(2)} onDone={(n, f, w) => {
            setProducts(n)
            setFrequency(f)
            setWhere(w ?? '')
            go(4)
          }} />}
          {step === 3 && path === 'edi' && <EdiPath flow={flow} onBack={() => go(2)} onDone={(n, f, note) => { setProducts(n); setFrequency(f); setWhere(note ?? ''); go(4) }} />}
          {step === 3 && path === 'api' && <ApiPath flow={flow} onBack={() => go(2)} onDone={(n, f) => { setProducts(n); setFrequency(f); go(4) }} />}
          {step === 3 && path === 'mixed' && <MixedPath flow={flow} onBack={() => go(2)} initial={mix} onDone={(n, f, m) => { setProducts(n); setFrequency(f); setMix(m); go(4, m) }} />}

          {step === 4 && setup && <OrdersStep key={JSON.stringify(setup)} setup={setup} supplier={supplier} onBack={() => go(3)} onDone={(o) => { setOrders(o); go(5) }} />}

          {step === 5 && orders && (
            <section className="stack">
              <h1>Review and send to Coastline</h1>
              <p className="lede">Run one test of the four jobs below and answer three business questions. Once you send it, Coastline switches you on. Nothing gets asked again by email.</p>
              <JobsCard jobs={jobs} tested={jobsTested} onTested={() => setJobsTested(true)} />
              <BusinessCard supplier={supplier} value={business} onChange={setBusiness} />
              <div className="card">
                <table className="data" style={{ fontSize: 14 }}>
                  <tbody>
                    <tr><td className="muted" style={{ width: 170 }}>Products</td><td>{products} products with price to Coastline{where.startsWith('Retail price and MAP still') ? ' and quantity (retail price and MAP to come)' : ', retail price and quantity'}</td></tr>
                    <tr><td className="muted">Connected by</td><td>{PATHS.find((p) => p.key === path)!.title}{where && <span className="muted"> · {where}</span>}</td></tr>
                    <tr><td className="muted">Shipping</td><td>{orders.shipping}</td></tr>
                    {CONTACT_ROLES.map(([k, label]) => <tr key={k}><td className="muted">{label}</td><td>{contacts[k].name}, {contacts[k].email}</td></tr>)}
                  </tbody>
                </table>
              </div>
              <div className="footer-bar">
                <button className="btn quiet" onClick={() => go(4)}>Back</button>
                {(!jobsTested || !businessDone) && <span className="small-text muted still-needed" role="status">Still needed: {[!jobsTested && 'test the 4 jobs', !business.terms && 'payment terms', !business.w9 && 'W-9', !business.returns && 'returns'].filter(Boolean).join(', ')}</span>}
                <BusyButton className="btn" disabled={!jobsTested || !businessDone} title={!jobsTested ? 'Test the 4 jobs first' : !businessDone ? 'Answer the business details first' : undefined} busyText="Sending to Coastline…" ms={1400} onClick={() => {
                  const end = Date.now()
                  setFinishedAt(end)
                  setStep(6)
                  const mins = Math.max(1, Math.round((end - (startedAt ?? end)) / 60000))
                  update(supplier.id, { step: 6, status: 'ready for review', waitingOn: 'You', path, mix: path === 'mixed' ? final ?? undefined : undefined, business: business as Business, productCount: products, minutes: mins, jobs: jobs.map(({ name, how, when }) => ({ name, how, when })), lastActivity: `Sent for review just now · took ${mins} min` })
                  mail(sentMail({ ...supplier, business: business as Business }, mins, where.startsWith('Retail price and MAP still') ? where : undefined))
                  notify('Sent to Coastline')
                }}>Send to Coastline</BusyButton>
              </div>
            </section>
          )}

          {sent && (
            <section className="stack">
              <h1>Sent. You're all set.</h1>
              <p className="lede">Dana at Coastline will switch you on, and you'll get an email when your products are live. Your first orders arrive {{ shopify: 'in your Shopify admin', api: 'when your code polls for them', edi: 'as 850s in /out', email: 'in your orders inbox', files: 'in your orders folder', web: 'in your orders folder' }[final?.orders ?? 'files']}.</p>
              <div className="card">
                <p className="muted small-text">Your time in this setup</p>
                <p style={{ fontFamily: 'var(--display)', fontSize: '2.6rem', lineHeight: 1.1 }}>{spoken}</p>
                <p className="muted small-text" style={{ marginTop: 6 }}>Everything was settled on this page, so there’s nothing to chase by email.</p>
              </div>
            </section>
          )}
        </div>
        <HelpPanel step={step} path={path} supplier={supplier} openGuide={openGuide} />
        </div>
      </main>
    </div>
  )
}

function Welcome({ supplier, contacts, setContacts, onStart }: { supplier: Supplier; contacts: Contacts; setContacts: (c: Contacts) => void; onStart: () => void }) {
  const ok = CONTACT_ROLES.every(([k]) => contacts[k].name.trim() && validEmail(contacts[k].email))
  const first = /team/i.test(supplier.contact) ? supplier.contact.replace(/ \(.*\)/, '') : supplier.contact.split(' ')[0]
  const fields = FIELDS.filter((f) => supplier.req.fields.includes(f.key)).map((f) => f.label)
  return (
    <section className="stack">
      <h1>Hi {first}, let's get you selling on Coastline.</h1>
      <p className="lede">Most suppliers finish in about 15 minutes. Your answers save as you go, and you can send any step to a colleague.</p>
      <div className="card">
        <h2 style={{ marginBottom: 14 }}>What Coastline needs from you</h2>
        <ol className="needs3">
          <li><b>Products, prices and stock <Tip text={`From your Shopify store or the spreadsheet you already have: ${fields.join(', ')}.`} /></b><span>From Shopify or the spreadsheet you already have</span></li>
          <li><b>How you get orders</b><span>Usually the way you get them today</span></li>
          <li><b>How tracking gets back</b><span>Often automatic</span></li>
        </ol>
        <p className="small-text muted" style={{ marginTop: 12 }}>Stock updates {supplier.req.frequency.toLowerCase()}. Orders ship within {supplier.req.handlingDays} business days. At the end we ask three business questions: payment terms, returns, and your W-9 (a PDF or a phone photo of it is fine).</p>
      </div>
      <div className="card">
        <h2>Who should Coastline contact?</h2>
        <p className="muted small-text" style={{ margin: '4px 0 14px' }}>We've put you in for both. Change either one if someone else handles it.</p>
        <div className="contacts">
          {CONTACT_ROLES.map(([k, label]) => (
            <div key={k} className="contact-row">
              <span className="contact-role">{label}</span>
              <input aria-label={`${label} name`} value={contacts[k].name} onChange={(e) => setContacts({ ...contacts, [k]: { ...contacts[k], name: e.target.value } })} />
              <input aria-label={`${label} email`} type="email" value={contacts[k].email} onChange={(e) => setContacts({ ...contacts, [k]: { ...contacts[k], email: e.target.value } })} />
            </div>
          ))}
        </div>
        {!ok && <p className="err-line small-text" role="alert">Add a name and a full email address for both.</p>}
      </div>
      <SecurityNote>Never email passwords or access keys to Coastline. Anything private goes into this page only.</SecurityNote>
      <div className="footer-bar">
        <span className="muted small-text">Invited by Dana Ruiz, Ops Manager at Coastline Living</span>
        <button className="btn" disabled={!ok} onClick={onStart}>Start setup</button>
      </div>
    </section>
  )
}
