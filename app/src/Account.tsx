import { connectionLabel } from './lib/mix'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ACCOUNTS, type Account, type Issue, type Upload } from './lib/accounts'
import { PATHS, type Activity, type Supplier } from './lib/data'
import { read846, type Edi846 } from './lib/edi'
import { FIELDS } from './lib/feed'
import { jobsFor } from './Jobs'
import { BusyButton, Modal, Spinner, Tip } from './ui'
import { DiagnoseCard } from './Diagnose'

type Tab = 'overview' | 'uploads' | 'issues' | 'activity'

const EMPTY: Account = { connection: [], uploads: [], issues: [], timeline: [] }

/** Slide-over with everything Coastline can see in one supplier's setup. */
export function AccountDrawer({ s, stage, activity, onClose, actions, onMessage, tab: routeTab, onTab, onLink, onPause }: { s: Supplier; stage: string; activity: Activity[]; onClose: () => void; actions: React.ReactNode; onMessage: (to: string, text: string) => void; tab?: string; onTab: (t: Tab) => void; onLink: (on: boolean) => void; onPause: (paused: boolean) => void }) {
  const [confirm, setConfirm] = useState<'link' | 'pause' | null>(null)
  const linkOn = s.linkActive !== false
  const acct = ACCOUNTS[s.id] ?? EMPTY
  const tab: Tab = (['overview', 'uploads', 'issues', 'activity'] as Tab[]).includes(routeTab as Tab) ? (routeTab as Tab) : 'overview'
  const setTab = onTab
  const [open, setOpen] = useState<string | null>(null) // upload being viewed
  const [jump, setJump] = useState<number | null>(null)
  const [edi, setEdi] = useState<Record<string, Edi846>>({})

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  // Read any real sample files and check them, so EDI problems come from the file itself.
  useEffect(() => {
    acct.uploads.filter((u) => u.kind === 'edi' && u.sample).forEach(async (u) => {
      const text = await (await fetch(`/samples/${u.sample}`)).text()
      setEdi((m) => ({ ...m, [u.name]: read846(text) }))
    })
  }, [acct])

  const issues: (Issue & { file?: string; line?: number })[] = useMemo(() => [
    ...Object.entries(edi).flatMap(([file, r]) => r.issues.map((i) => ({ ...i, file }))),
    ...acct.issues,
  ].sort((a, b) => Number(b.level === 'error') - Number(a.level === 'error')), [edi, acct])
  const errors = issues.filter((i) => i.level === 'error').length
  const path = PATHS.find((p) => p.key === s.path)
  // A supplier who just sent their setup from the demo has no mocked account yet: show what their jobs say.
  const connection = acct.connection.length ? acct.connection : (s.jobs ?? []).map((j) => [j.name, j.how] as [string, string])
  const jobs = s.jobs ?? (s.path && (s.path !== 'mixed' || s.mix) ? jobsFor(s.mix ?? s.path, s.req.frequency, s.productCount ?? 0) : [])
  const feed = [...activity.filter((a) => a.who === s.name).map((a) => ({ when: a.when, text: a.text })), ...[...acct.timeline].reverse()]
  const jobState = s.paused ? 'Paused' : s.status === 'live' ? 'Running' : s.status === 'ready for review' ? 'Tested' : 'Not tested yet'

  const viewing = acct.uploads.find((u) => u.name === open)

  return (
    <div className="drawer-back" onClick={onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`${s.name} account`} onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <span className="avatar lg" aria-hidden="true">{s.name.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('')}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2>{s.name}</h2>
            <p className="muted small-text">{s.contact} · {s.email}</p>
          </div>
          <button className="btn quiet close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="drawer-status">
          <span className={`pill ${s.paused ? '' : s.status === 'live' ? 'ok' : s.stalled || errors ? 'warn' : ''}`}>{s.paused ? 'Paused' : s.stalled ? 'Stalled' : s.status === 'live' ? 'Live' : stage}</span>{!linkOn && <span className="pill warn">Link off</span>}
          <span className="small-text muted">{path ? `Connects by ${connectionLabel(path.short, s.mix)}` : 'Hasn’t picked a connection yet'} · waiting on <b>{s.waitingOn}</b></span>
          <span className="drawer-actions">{actions}</span>
        </div>

        <div className="tabs drawer-tabs" role="tablist">
          {(['overview', 'uploads', 'issues', 'activity'] as Tab[]).map((t) => (
            <button key={t} role="tab" className="tab" aria-selected={tab === t} onClick={() => { setTab(t); setOpen(null) }}>
              {t === 'uploads' ? 'Files and data' : t[0].toUpperCase() + t.slice(1)}
              {t === 'issues' && issues.length > 0 && <span className={`count ${errors ? 'bad' : ''}`}>{issues.length}</span>}
            </button>
          ))}
        </div>

        <div className="drawer-body">
          {tab === 'overview' && (
            <div className="stack">
              <dl className="facts">
                <div><dt>Products</dt><dd>{s.productCount ? s.productCount.toLocaleString() : '—'}</dd></div>
                <div><dt>Supplier time</dt><dd>{s.minutes ? `${s.minutes} min` : '—'}</dd></div>
                <div><dt><Tip text="Problems that would stop a file or job from running. Warnings don’t block anything.">Errors</Tip></dt><dd className={errors ? 'bad' : ''}>{errors}</dd></div>
              </dl>
              <div>
                <h3>Connection</h3>
                {connection.length ? (
                  <table className="data kv"><tbody>{connection.map(([k, v]) => <tr key={k}><td className="muted">{k}</td><td>{v}</td></tr>)}</tbody></table>
                ) : <p className="muted small-text">Nothing connected yet. {s.contact.replace(/ \(.*\)/, '')} hasn’t reached this step.</p>}
              </div>
              <div>
                <h3>Access</h3>
                <ul className="access">
                  <li>
                    <div><b>Setup link</b><span>{!linkOn ? `Turned off. Nobody at ${s.name} can open their setup.` : s.status === 'live' ? 'Active. They can sign in to update contacts or shipping.' : 'Active. Expires 30 days after the invite.'}</span></div>
                    {linkOn ? (
                      <span className="row">
                        <button className="btn quiet small" onClick={() => navigator.clipboard?.writeText(`${location.origin}/#/setup/${s.id}`)}>Copy link</button>
                        <button className="btn secondary small danger" onClick={() => setConfirm('link')}>Turn off link</button>
                      </span>
                    ) : <BusyButton className="btn small" busyText="Sending…" ms={800} onClick={() => onLink(true)}>Send a new link</BusyButton>}
                  </li>
                  {s.status === 'live' && (
                    <li>
                      <div><b>Connection</b><span>{s.paused ? 'Paused. No stock imports and no orders sent to them.' : 'Live. All 4 jobs are running.'}</span></div>
                      {s.paused
                        ? <BusyButton className="btn small" busyText="Switching on…" ms={900} onClick={() => onPause(false)}>Resume</BusyButton>
                        : <button className="btn secondary small danger" onClick={() => setConfirm('pause')}>Pause supplier</button>}
                    </li>
                  )}
                </ul>
              </div>
              <div>
                <h3>What Coastline asked for</h3>
                <p className="small-text">{FIELDS.filter((f) => s.req.fields.includes(f.key)).map((f) => f.label).join(', ')}. Stock and price {s.req.frequency.toLowerCase()}. Ships within {s.req.handlingDays} business days.</p>
              </div>
              {jobs.length > 0 && (
                <div>
                  <h3>Jobs</h3>
                  <table className="data"><tbody>{jobs.map((j) => (
                    <tr key={j.name}><td><b>{j.name}</b><div className="muted small-text">{j.how}</div></td><td className="muted small-text">{j.when}</td>
                      <td><span className={`pill ${jobState === 'Not tested yet' || jobState === 'Paused' ? '' : 'ok'}`}>{jobState === 'Running' && <span className="pulse" aria-hidden="true" />}{jobState}</span></td></tr>
                  ))}</tbody></table>
                </div>
              )}
            </div>
          )}

          {tab === 'uploads' && !viewing && (
            acct.uploads.length ? (
              <ul className="uploads">
                {acct.uploads.map((u) => (
                  <li key={u.name}>
                    <span className={`kind ${u.kind}`}>{u.kind.toUpperCase()}</span>
                    <div><b>{u.name}</b><span className="muted small-text">{u.when} · {u.summary}</span></div>
                    {(u.sample || u.text) && <button className="btn secondary small" onClick={() => { setOpen(u.name); setJump(null) }}>View</button>}
                  </li>
                ))}
              </ul>
            ) : <p className="muted small-text empty">No files or data yet. They show up here as soon as {s.name} connects.</p>
          )}
          {tab === 'uploads' && viewing && <UploadView u={viewing} edi={edi[viewing.name]} jump={jump} onBack={() => setOpen(null)} />}

          {tab === 'issues' && (
            issues.length ? (
              <div className="stack">
              <DiagnoseCard key={s.id} s={s} stage={stage} issues={issues} onSend={onMessage} />
              <ul className="issues">
                {issues.map((i, k) => (
                  <li key={k} className={i.level}>
                    <div className="issue-head"><span className={`pill ${i.level === 'error' ? 'warn' : ''}`}>{i.level === 'error' ? 'Blocks the file' : 'Warning'}</span>{i.code && <Tip text="The Flxpoint check this matches. Your EDI team can look it up in the Flxpoint EDI docs."><code>{i.code}</code></Tip>}</div>
                    <b>{i.title}</b>
                    <p className="small-text">{i.fix}</p>
                    {i.file && i.line && <button className="btn quiet small" onClick={() => { setTab('uploads'); setOpen(i.file!); setJump(i.line!) }}>See line {i.line} in the file</button>}
                  </li>
                ))}
              </ul>
              </div>
            ) : <p className="muted small-text empty">No problems found. Every file and job checked out.</p>
          )}

          {tab === 'activity' && (
            <ol className="feed">{feed.map((a, i) => <li key={i}><span className="feed-dot" aria-hidden="true" /><div>{a.text}<span className="muted">{a.when}</span></div></li>)}</ol>
          )}
        </div>
      </aside>
      {confirm && (
        <Modal title={confirm === 'link' ? `Turn off ${s.name}’s setup link?` : `Pause ${s.name}?`} onClose={() => setConfirm(null)}>
          <p>{confirm === 'link'
            ? `Anyone using the link is signed out and can’t open it again, including colleagues they sent a step to. Their answers so far are kept, and you can send a new link any time.`
            : `Coastline stops importing their stock and stops sending them orders. Their products show as out of stock until you resume. Nothing is deleted.`}</p>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 20 }}>
            <button className="btn secondary" onClick={() => setConfirm(null)}>Cancel</button>
            <BusyButton className="btn danger-solid" busyText={confirm === 'link' ? 'Turning off…' : 'Pausing…'} ms={900} onClick={() => { if (confirm === 'link') onLink(false); else onPause(true); setConfirm(null) }}>{confirm === 'link' ? 'Turn off link' : 'Pause supplier'}</BusyButton>
          </div>
        </Modal>
      )}
    </div>
  )
}

function UploadView({ u, edi, jump, onBack }: { u: Upload; edi?: Edi846; jump: number | null; onBack: () => void }) {
  const [text, setText] = useState(u.text ?? '')
  const pre = useRef<HTMLPreElement>(null)
  useEffect(() => { if (jump && text) (pre.current?.children[jump - 1] as HTMLElement | undefined)?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, [jump, text])
  useEffect(() => { if (u.sample && !u.text) fetch(`/samples/${u.sample}`).then((r) => r.text()).then(setText) }, [u])
  if (!text) return <p className="busy"><Spinner />Opening the file…</p>
  const bad = new Map((edi?.issues ?? []).map((i) => [i.line, i]))
  const lines = edi ? edi.lines : text.trim().split('\n')
  return (
    <div className="stack">
      <button className="btn quiet small" onClick={onBack}>← All files</button>
      <div className="row" style={{ justifyContent: 'space-between' }}><b>{u.name}</b><span className="muted small-text">{u.when}</span></div>
      {edi && (
        <p className="small-text">From <b>{edi.sender}</b> to <b>{edi.receiver}</b>, version {edi.version}, {edi.testMode ? 'test mode' : 'production mode'}. {edi.items.length} items read. {edi.issues.length ? `${edi.issues.length} lines need a fix — hover a red line to see why.` : 'No problems.'}</p>
      )}
      <pre className="raw" ref={pre}>{lines.map((l, i) => {
        const issue = edi ? bad.get(i + 1) : undefined
        const blank = !edi && i > 0 && /,$/.test(l)
        return (
          <span key={i} className={`raw-line ${issue ? issue.level : blank ? 'warn' : ''} ${jump === i + 1 ? 'jumped' : ''}`} tabIndex={issue ? 0 : undefined}>
            <i>{i + 1}</i>{l}{edi ? '~' : ''}
            {issue && <span role="tooltip" className="tip wide">{issue.title} {issue.fix}</span>}
          </span>
        )
      })}</pre>
      {edi && (
        <table className="data">
          <thead><tr><th>SKU</th><th>UPC</th><th>Product</th><th className="num">Cost</th><th className="num">Qty</th></tr></thead>
          <tbody>{edi.items.map((it) => <tr key={it.sku}><td>{it.sku}</td><td>{it.upc}</td><td>{it.title}</td><td className="num">{it.cost?.toFixed(2)}</td><td className="num">{it.qty}</td></tr>)}</tbody>
        </table>
      )}
    </div>
  )
}
