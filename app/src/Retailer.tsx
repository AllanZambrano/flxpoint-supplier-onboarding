import { poss, termsMail, fixListMail, cleanupMail, cleanupOffMail, inviteMail, liveMail, newLinkMail, reminderMail, type Mail } from './lib/mail'
import { COASTLINE_TERMS, RETURNS } from './Business'
import { connectionLabel } from './lib/mix'
import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { DEFAULT_REQ, PATHS, REQUIRED_ALWAYS, SEED, type Activity, type Supplier } from './lib/data'
import { FIELDS, type FieldKey } from './lib/feed'
import { jobsFor } from './Jobs'
import { BusyButton, Lock, Modal, SecurityNote, Tip } from './ui'
import { AccountDrawer } from './Account'
import { CLEANUPS } from './lib/edi'

const STAGES = ['Invited', 'Getting started', 'Connecting products', 'Orders and testing', 'Your review', 'Live']

/** Where a supplier sits in the onboarding pipeline, 0 = invited … 5 = live. */
export function stageOf(s: Supplier) {
  if (s.status === 'live') return 5
  if (s.status === 'ready for review') return 4
  if (s.step >= 4) return 3
  if (s.step === 3) return 2
  if (s.step >= 1) return 1
  return 0
}

type Filter = 'all' | 'you' | 'setup' | 'stalled' | 'live'
const FILTERS: { key: Filter; label: string; test: (s: Supplier) => boolean }[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'you', label: 'Needs you', test: (s) => s.status === 'ready for review' },
  { key: 'setup', label: 'Setting up', test: (s) => s.status === 'invited' || s.status === 'in progress' },
  { key: 'stalled', label: 'Stalled', test: (s) => s.stalled },
  { key: 'live', label: 'Live', test: (s) => s.status === 'live' },
]

const initials = (name: string) => name.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('')
const median = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length ? (a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2)) : 0 }
function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

interface Props {
  suppliers: Supplier[]
  setSuppliers: Dispatch<SetStateAction<Supplier[]>>
  update: (id: string, patch: Partial<Supplier>) => void
  activity: Activity[]
  log: (who: string, text: string) => void
  openAs: (id: string) => void
  viewId: string | null
  tab?: string
  openAccount: (id: string | null, tab?: string) => void
  notify: (t: string) => void
  mail: (m: Mail | Mail[]) => void
}

export function Retailer({ suppliers, setSuppliers, update, activity, log, openAs, notify, mail, viewId, tab, openAccount }: Props) {
  const setViewId = (id: string | null) => openAccount(id)
  const [inviting, setInviting] = useState(false)
  const [reviewing, setReviewing] = useState<Supplier | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [stage, setStage] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const viewing = suppliers.find((x) => x.id === viewId)
  const tableRef = useRef<HTMLDivElement>(null)

  const live = suppliers.filter((s) => s.status === 'live')
  const setup = suppliers.filter((s) => s.status === 'invited' || s.status === 'in progress')
  const review = suppliers.filter((s) => s.status === 'ready for review')
  const stalled = suppliers.filter((s) => s.stalled)
  // A stalled supplier Dana already chased stays stalled, but it's waiting on them now, not on her.
  const needsYou = stalled.filter((s) => !s.nudged)
  const chased = stalled.filter((s) => s.nudged)
  const open = review.length + needsYou.length
  const timed = suppliers.filter((s) => s.minutes != null && s.status !== 'invited')
  const order: Supplier['status'][] = ['ready for review', 'in progress', 'invited', 'live']
  const q = query.trim().toLowerCase()
  const rows = suppliers
    .filter(FILTERS.find((f) => f.key === filter)!.test)
    .filter((s) => stage == null || stageOf(s) === stage)
    .filter((s) => !q || `${s.name} ${s.contact}`.toLowerCase().includes(q))
    .sort((a, b) => Number(b.stalled) - Number(a.stalled) || order.indexOf(a.status) - order.indexOf(b.status))

  const showTable = (f: Filter, st: number | null = null) => {
    setFilter(f); setStage(st)
    tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const remind = (s: Supplier) => { mail(reminderMail(s)); update(s.id, { lastActivity: 'Reminder sent just now', nudged: true }); notify(`Reminder sent to ${s.waitingOn}`) }
  const canOpen = (s: Supplier) => s.linkActive !== false && (s.id === 'saltmarsh' || s.id === 'ridgeline' || s.id === 'summit' || s.status === 'invited' || !SEED.some((x) => x.id === s.id)) && s.status !== 'live' && s.status !== 'ready for review'

  return (
    <main className="page dash">
      <header className="hero-card dash-hero">
        <Waves />
        <p className="hero-card-kicker">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} · Supplier onboarding</p>
        <div className="dash-hero-row">
          <div>
            <h1>{greeting()}, Dana</h1>
            <p>{open === 0 ? (chased.length ? `Nothing new needs you. Still waiting on ${chased.map((x) => x.name).join(' and ')} after you chased them.` : 'Nothing is waiting on you. Every supplier setup is moving.') : `${open} supplier${open > 1 ? 's' : ''} need${open > 1 ? '' : 's'} you today. Start here:`}</p>
          </div>
          <button className="btn hero-btn" onClick={() => setInviting(true)}>Invite a supplier</button>
        </div>
        <div className="hero-card-chips">
          {review.map((x) => <button key={x.id} onClick={() => setViewId(x.id)}><span>Ready for review</span><b>{x.name}</b></button>)}
          {needsYou.map((x) => <button key={x.id} className="hot" onClick={() => openAccount(x.id, 'issues')}><span>Stuck · {x.lastActivity.split(' · ')[0]}</span><b>{x.name}</b></button>)}
          {chased.map((x) => <button key={x.id} onClick={() => openAccount(x.id, 'activity')}><span>Chased · waiting on them</span><b>{x.name}</b></button>)}
          {open === 0 && !chased.length && <button onClick={() => showTable('setup')}><span>All caught up</span><b>See who’s setting up</b></button>}
        </div>
      </header>

      <section className="kpis" aria-label="Summary">
        <div className="kpi hero">
          <span className="kpi-label">Median supplier time to finish setup <Tip text="Minutes each supplier spent in their setup link, from Start setup to Send. Waiting on a colleague doesn’t count." /></span>
          <b className="kpi-value">{median(timed.map((s) => s.minutes!))}<small> min</small></b>
          <MinuteStrip items={timed} />
          <span className="kpi-sub">Setting up a supplier by email used to take 2 days to 3 weeks.</span>
        </div>
        <button className="kpi" onClick={() => showTable('live')}>
          <span className="kpi-label">Live suppliers</span>
          <b className="kpi-value">{live.length}</b>
          <span className="kpi-sub">{live.filter((s) => !s.paused).reduce((n, s) => n + (s.productCount ?? 0), 0).toLocaleString()} products syncing{live.some((s) => s.paused) ? ` · ${live.filter((s) => s.paused).length} paused` : ''}</span>
        </button>
        <button className="kpi" onClick={() => showTable('setup')}>
          <span className="kpi-label">Setting up <Tip text="Invited or partway through. Stalled means no progress for 2 days; they get an automatic reminder." /></span>
          <b className="kpi-value">{setup.length}</b>
          <span className={`kpi-sub ${stalled.length ? 'alert' : ''}`}>{stalled.length ? `${stalled.length} stalled 2+ days` : 'None stalled'}</span>
        </button>
        <button className={`kpi ${review.length ? 'attn' : ''}`} onClick={() => showTable('you')}>
          <span className="kpi-label">Ready for your review</span>
          <b className="kpi-value">{review.length}</b>
          <span className="kpi-sub">{review.length ? 'Approve to switch them on' : 'All caught up'}</span>
        </button>
      </section>

      <div className="dash-row">
        <section className="card" aria-labelledby="attn-h">
          <div className="panel-title"><h2 id="attn-h">Needs your attention</h2><span className="muted small-text">{open} open</span></div>
          {open + chased.length === 0 ? (
            <p className="muted small-text empty">Nothing needs you right now. Suppliers that finish setup or get stuck show up here.</p>
          ) : (
            <ul className="attn-list">
              {review.map((s) => (
                <li key={s.id}>
                  <Avatar name={s.name} />
                  <div><b><button className="linklike" onClick={() => setViewId(s.id)}>{s.name}</button> is ready to go live</b><span>{s.productCount} products · all 4 jobs tested · {s.lastActivity.replace(/ · took.*/, '')}</span></div>
                  <button className="btn small" onClick={() => setReviewing(s)}>Review</button>
                </li>
              ))}
              {stalled.map((s) => (
                <li key={s.id}>
                  <Avatar name={s.name} />
                  <div><b><button className="linklike" onClick={() => setViewId(s.id)}>{s.name}</button> is stuck on {STAGES[stageOf(s)].toLowerCase()}</b><span>Waiting on {s.waitingOn} · {s.lastActivity}</span></div>
                  {s.nudged ? <span className="pill">Chased</span> : <BusyButton className="btn secondary small" busyText="Sending…" ms={700} onClick={() => remind(s)}>Send reminder</BusyButton>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="pipe-h">
          <div className="panel-title"><h2 id="pipe-h">Onboarding pipeline <Tip text="How many suppliers sit at each stage right now. Click a bar to see them in the table." /></h2><span className="muted small-text">{suppliers.length} suppliers</span></div>
          <Pipeline suppliers={suppliers} active={stage} onPick={(i) => showTable('all', stage === i ? null : i)} />
        </section>

        <section className="card" aria-labelledby="act-h">
          <div className="panel-title"><h2 id="act-h">Recent activity</h2></div>
          <ol className="feed">
            {activity.slice(0, 6).map((a, i) => (
              <li key={`${a.who}-${a.text}-${i}`}><span className="feed-dot" aria-hidden="true" /><div><b>{a.who}</b> {a.text}<span className="muted">{a.when}</span></div></li>
            ))}
          </ol>
        </section>
      </div>

      <section className="card table-card" ref={tableRef} aria-labelledby="all-h">
        <div className="table-tools">
          <h2 id="all-h">All suppliers</h2>
          <div className="tabs" role="tablist" aria-label="Filter suppliers">
            {FILTERS.map((f) => (
              <button key={f.key} role="tab" aria-selected={filter === f.key} className="tab" onClick={() => { setFilter(f.key); setStage(null) }}>
                {f.label}<span className="count">{suppliers.filter(f.test).length}</span>
              </button>
            ))}
          </div>
          <input className="search" type="search" placeholder="Search suppliers" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search suppliers" />
        </div>
        {stage != null && (
          <div className="row" style={{ marginBottom: 10 }}>
            <button className="chip" aria-pressed="true" onClick={() => setStage(null)}>Stage: {STAGES[stage]} <span aria-hidden="true">×</span><span className="sr-only">Clear stage filter</span></button>
          </div>
        )}
        <table className="data suppliers">
          <thead>
            <tr><th>Supplier</th><th>Connection</th><th>Step <Tip text="Where they are in the 6 stages, from Invited to Live." /></th><th>Waiting <Tip text="The person the next move belongs to. It can be a colleague they handed a step to, or you." /></th><th>Last activity</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const st = stageOf(s)
              return (
                <tr key={s.id}>
                  <td data-label="Supplier"><div className="who"><Avatar name={s.name} /><div><button className="linklike" onClick={() => setViewId(s.id)}>{s.name}</button><div className="muted small-text">{s.contact}</div></div></div></td>
                  <td data-label="Connection">{s.path ? connectionLabel(PATHS.find((p) => p.key === s.path)!.short, s.mix) : <span className="muted">Not chosen yet</span>}</td>
                  <td data-label="Step">
                    <div className={`prog ${st === 5 ? 'done' : ''}`} role="img" aria-label={`Stage ${st + 1} of 6: ${STAGES[st]}`}><span style={{ width: `${(st / 5) * 100}%` }} /></div>
                    <span className="small-text">{STAGES[st]}</span>{s.paused && <span className="pill" style={{ marginLeft: 6 }}>Paused</span>}{s.linkActive === false && <span className="pill warn" style={{ marginLeft: 6 }}>Link off</span>}
                  </td>
                  <td data-label="Waiting"><span className={`waiting ${s.waitingOn === 'You' ? 'you' : ''}`}>{s.waitingOn}</span></td>
                  <td data-label="Last activity" className={s.stalled ? 'stalled' : 'muted'}>{s.stalled && <span className="pill warn" style={{ marginRight: 6 }}>Stalled</span>}{s.lastActivity}</td>
                  <td className="actions">
                    {s.status === 'ready for review' && <button className="btn small" onClick={() => setReviewing(s)}>Review and approve</button>}
                    {(s.status === 'in progress' || s.status === 'invited') && s.linkActive !== false && (
                      s.nudged && s.stalled ? <span className="pill">Chased</span> : <BusyButton className="btn secondary small" busyText="Sending…" ms={700} onClick={() => remind(s)}>Send reminder</BusyButton>
                    )}
                    {canOpen(s) && <button className="btn quiet small" onClick={() => openAs(s.id)}>Open their link</button>}
                  </td>
                </tr>
              )
            })}
            {rows.length === 0 && <tr><td colSpan={6} className="muted empty">No suppliers match. <button className="btn quiet small" onClick={() => { setFilter('all'); setStage(null); setQuery('') }}>Show all</button></td></tr>}
          </tbody>
        </table>
        <p className="muted small-text" style={{ marginTop: 12 }}>Suppliers who go 2 days without progress get an automatic reminder, sent to whoever the step is waiting on.</p>
      </section>

      {viewing && (
        <AccountDrawer key={viewing.id} s={viewing}
          onLink={(on) => { if (on) mail(newLinkMail(viewing)); update(viewing.id, { linkActive: on, lastActivity: on ? 'New setup link sent just now' : 'Setup link turned off just now' }); notify(on ? `New setup link sent to ${viewing.contact}` : `${poss(viewing.name)} setup link is off`) }}
          onCleanups={(next, left) => {
            const prev = viewing.cleanups ?? []
            const todo = (id: string) => CLEANUPS.find((r) => r.id === id)!.todo
            const on = next.filter((x) => !prev.includes(x))
            const off = prev.filter((x) => !next.includes(x))
            // Once only the test order is left, the supplier stops being stalled; if a rule goes off and file problems come back, so does the stall.
            const status = on.length && !left.length ? { stalled: false, lastActivity: 'File accepted as is · waiting on the test order reply' }
              : off.length && left.length ? { stalled: true, lastActivity: 'File problems back · clean-up rule turned off' } : {}
            setSuppliers((l) => l.map((x) => (x.id !== viewing.id ? x : { ...x, cleanups: next, ...status })))
            if (on.length) { log(viewing.name, `had ${on.length} clean-up rule${on.length === 1 ? '' : 's'} turned on by Dana`); mail(cleanupMail(viewing, on.map(todo), left)); notify(`Clean-up rules on for ${viewing.name}`) }
            else if (off.length) { log(viewing.name, `had “${off.map(todo).join('”, “')}” turned off by Dana`); if (left.length) mail(cleanupOffMail(viewing, left)); notify(`Clean-up rule off for ${viewing.name}`) }
          }}
          onPause={(p) => { update(viewing.id, { paused: p, lastActivity: p ? 'Paused just now' : 'Resumed just now' }); notify(p ? `${viewing.name} is paused` : `${viewing.name} is live again`) }} tab={tab} onTab={(t) => openAccount(viewing.id, t)} stage={STAGES[stageOf(viewing)]} activity={activity} onClose={() => setViewId(null)} onMessage={(to, text) => { mail(fixListMail(viewing, to, text)); update(viewing.id, { lastActivity: `Fix list sent to ${to} just now`, nudged: true }); notify(`Message sent to ${to}`) }} actions={<>
          {viewing.status === 'ready for review' && <button className="btn small" onClick={() => setReviewing(viewing)}>Review and approve</button>}
          {(viewing.status === 'in progress' || viewing.status === 'invited') && viewing.linkActive !== false && <BusyButton className="btn secondary small" busyText="Sending…" ms={700} onClick={() => remind(viewing)}>Send reminder</BusyButton>}
          {canOpen(viewing) && <button className="btn quiet small" onClick={() => { setViewId(null); openAs(viewing.id) }}>Open their link</button>}
        </>} />
      )}
      {inviting && (
        <InviteModal
          onClose={() => setInviting(false)}
          onSend={(s) => { mail(inviteMail(s)); setSuppliers((l) => [s, ...l]); log(s.name, `was invited (${s.contact})`); setInviting(false); notify(`Invite sent to ${s.contact}`) }}
        />
      )}
      {reviewing && (
        <Modal title={`Review ${reviewing.name}`} onClose={() => setReviewing(null)}>
          <ReviewSummary s={reviewing} />
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 20 }}>
            <button className="btn secondary" onClick={() => setReviewing(null)}>Not yet</button>
            {reviewing.business && reviewing.business.terms !== COASTLINE_TERMS && (
              <BusyButton className="btn secondary" busyText="Sending…" ms={800} onClick={() => {
                mail(termsMail(reviewing))
                update(reviewing.id, { lastActivity: `Asked to keep ${COASTLINE_TERMS} just now` })
                notify(`Asked ${reviewing.contact} to keep ${COASTLINE_TERMS}`)
                setReviewing(null)
              }}>Ask for {COASTLINE_TERMS} instead</BusyButton>
            )}
            <BusyButton className="btn" busyText="Switching on…" ms={1200} onClick={() => {
              update(reviewing.id, { status: 'live', waitingOn: '—', lastActivity: `Live since today${reviewing.minutes ? ` · took ${reviewing.minutes} min` : ''}` })
              mail(liveMail(reviewing))
              notify(`${reviewing.name} is live. Their products will import on the next run.`)
              setReviewing(null)
            }}>Approve and go live</BusyButton>
          </div>
        </Modal>
      )}
    </main>
  )
}

function Waves() {
  return (
    <svg className="hero-card-waves" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
      {[40, 75, 110, 145, 180].map((y, i) => <path key={y} d={`M0 ${y}c50-30 100-30 150 0s100 30 150 0 100-30 150 0`} fill="none" stroke="#fff" strokeWidth="2" opacity={0.08 + i * 0.03} />)}
    </svg>
  )
}

function Avatar({ name }: { name: string }) {
  return <span className="avatar" aria-hidden="true">{initials(name)}</span>
}

/** One dot per supplier on a 0–30 minute line; hover or focus shows who. */
function MinuteStrip({ items }: { items: Supplier[] }) {
  const max = 30
  return (
    <div className="strip" role="list" aria-label="Minutes each supplier spent">
      <span className="strip-axis" aria-hidden="true"><i>0</i><i>15</i><i>30 min</i></span>
      {items.map((s) => (
        <span key={s.id} role="listitem" tabIndex={0} className="strip-dot" style={{ left: `${(Math.min(s.minutes!, max) / max) * 100}%` }} aria-label={`${s.name}: ${s.minutes} minutes`}>
          <span className="tip">{s.name}<b>{s.minutes} min</b></span>
        </span>
      ))}
    </div>
  )
}

/** Horizontal bars, one per stage. Click a bar to filter the table to that stage. */
function Pipeline({ suppliers, active, onPick }: { suppliers: Supplier[]; active: number | null; onPick: (i: number) => void }) {
  const byStage = STAGES.map((_, i) => suppliers.filter((s) => stageOf(s) === i))
  const max = Math.max(1, ...byStage.map((l) => l.length))
  return (
    <ul className="pipe">
      {STAGES.map((label, i) => {
        const list = byStage[i]
        return (
          <li key={label}>
            <button className={`pipe-row ${active === i ? 'on' : ''}`} onClick={() => onPick(i)} aria-pressed={active === i} aria-label={`${label}: ${list.length}. Show in table`}>
              <span className="pipe-label">{label}</span>
              <span className="pipe-track">
                {list.length > 0 && <span className={`pipe-bar ${i === 5 ? 'live' : i === 4 ? 'you' : ''}`} style={{ width: `${(list.length / max) * 100}%` }} />}
                <span className="pipe-n">{list.length}</span>
              </span>
              {list.length > 0 && <span className="tip">{list.map((s) => s.name).join(', ')}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function ReviewSummary({ s }: { s: Supplier }) {
  const path = PATHS.find((p) => p.key === s.path)
  const jobs = s.jobs ?? (s.path && (s.path !== 'mixed' || s.mix) ? jobsFor(s.mix ?? s.path, s.req.frequency, s.productCount ?? 0) : [])
  return (
    <div className="stack">
      <p><b>{s.productCount ?? 0} products</b> mapped with price to you, retail price and quantity. Connected by {path ? connectionLabel(path.short, s.mix) : '—'}. Ships within {s.req.handlingDays} business days.</p>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Job</th><th>How</th><th>When</th><th /></tr></thead>
          <tbody>{jobs.map((j) => <tr key={j.name}><td><b>{j.name}</b></td><td>{j.how}</td><td>{j.when}</td><td><span className="pill ok">Tested</span></td></tr>)}</tbody>
        </table>
      </div>
      {s.business && (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Business</th><th>Their answer</th><th /></tr></thead>
            <tbody>
              <tr><td><b>Payment terms</b></td><td>{s.business.terms}{s.business.terms !== COASTLINE_TERMS && <span className="small-text muted"> · your standard is {COASTLINE_TERMS}</span>}</td>
                <td>{s.business.terms === COASTLINE_TERMS ? <span className="pill ok">Standard</span> : <span className="pill warn">Asked for {s.business.terms}</span>}</td></tr>
              <tr><td><b>W-9</b></td><td>{s.business.w9}</td><td><span className="pill ok">On file</span></td></tr>
              <tr><td><b>Returns</b></td><td>{RETURNS[s.business.returns]}</td><td /></tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="small-text muted">Every check passed in the supplier's flow, and a test order went through all four jobs. {s.business && s.business.terms !== COASTLINE_TERMS
        ? `One thing to decide: they asked for ${s.business.terms} instead of ${COASTLINE_TERMS}. Approving accepts it; to say no, message them before approving.`
        : 'There are no open questions.'}</p>
    </div>
  )
}

function InviteModal({ onClose, onSend }: { onClose: () => void; onSend: (s: Supplier) => void }) {
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [email, setEmail] = useState('')
  const [fields, setFields] = useState<FieldKey[]>(DEFAULT_REQ.fields)
  const [frequency, setFrequency] = useState(DEFAULT_REQ.frequency)
  const [handlingDays, setHandlingDays] = useState(DEFAULT_REQ.handlingDays)
  const ok = name && contact && /.+@.+\..+/.test(email)
  const toggle = (k: FieldKey) => setFields((f) => (f.includes(k) ? f.filter((x) => x !== k) : [...f, k]))

  return (
    <Modal title="Invite a supplier" onClose={onClose}>
      <form className="stack" onSubmit={(e) => e.preventDefault()}>
        <label className="field">Supplier company<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Saltmarsh Candle Co." required /></label>
        <div className="grid2">
          <label className="field">Contact name<input value={contact} onChange={(e) => setContact(e.target.value)} required /></label>
          <label className="field">Contact email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        </div>
        <div>
          <h3 style={{ marginBottom: 6 }}>What you need from them</h3>
          <p className="small-text muted" style={{ marginBottom: 8 }}>The ones with a lock are always needed. Tap the others to add or remove them.</p>
          <div className="row">
            {FIELDS.map((f) => {
              const locked = REQUIRED_ALWAYS.includes(f.key)
              return (
                locked
                  ? <span key={f.key} className="chip locked" title="Always needed"><Lock />{f.label}</span>
                  : <button type="button" key={f.key} className="chip" aria-pressed={fields.includes(f.key)} onClick={() => toggle(f.key)}>{f.label}</button>
              )
            })}
          </div>
        </div>
        <div className="grid2">
          <label className="field">Stock and price updates
            <select value={frequency} onChange={(e) => setFrequency(e.target.value)}>
              <option>Every hour</option><option>Every 4 hours</option><option>Once a day</option>
            </select>
          </label>
          <label className="field">Orders must ship within
            <select value={handlingDays} onChange={(e) => setHandlingDays(+e.target.value)}>
              {[1, 2, 3, 5].map((d) => <option key={d} value={d}>{d} business day{d > 1 ? 's' : ''}</option>)}
            </select>
          </label>
        </div>
        <SecurityNote>The invite link opens only this supplier's setup and expires in 30 days. In the real product it would be a signed, single-use sign-in link.</SecurityNote>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
          <BusyButton type="button" className="btn" busyText="Sending invite…" ms={1000} disabled={!ok} onClick={() => onSend({ id: `s-${Date.now()}`, name, contact, email, step: 0, waitingOn: contact, lastActivity: 'Invited just now', stalled: false, status: 'invited', req: { fields, frequency, handlingDays } })}>Send invite</BusyButton>
        </div>
      </form>
    </Modal>
  )
}
