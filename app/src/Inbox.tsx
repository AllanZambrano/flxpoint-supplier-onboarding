import { useEffect, useRef, useState } from 'react'
import type { Mail } from './lib/mail'

type Filter = 'all' | 'supplier' | 'coastline'

// React Email stays out of the main bundle, but loads right after the page does: a tab left open across a redeploy
// would otherwise ask for a file that no longer exists when the inbox opens.
let renderer: Promise<[typeof import('react-dom/server'), typeof import('./emails/CoastlineEmail')]> | null = null
const loadRenderer = () => (renderer ??= Promise.all([import('react-dom/server'), import('./emails/CoastlineEmail')]).catch((e) => { renderer = null; throw e }))
setTimeout(() => loadRenderer().catch(() => {}), 1500)

/** The demo inbox: every email the prototype "sends", rendered the way the recipient would see it. */
export function Inbox({ mail, onClose, onRead, onOpen }: { mail: Mail[]; onClose: () => void; onRead: (id: string) => void; onOpen: (cta: NonNullable<Mail['cta']>['open']) => void }) {
  const [filter, setFilter] = useState<Filter>('all')
  const shown = mail.filter((m) => filter === 'all' || m.audience === filter)
  const [openId, setOpenId] = useState<string | undefined>(shown[0]?.id)
  const open = mail.find((m) => m.id === openId) ?? shown[0]

  useEffect(() => { if (open && !open.read) onRead(open.id) }, [open, onRead])
  // Move focus into the panel, and give it back to whatever opened it on close.
  const closeBtn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeBtn.current?.focus()
    return () => opener?.focus?.()
  }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  return (
    <div className="inbox-scrim" onClick={onClose}>
      <aside className="inbox" role="dialog" aria-modal="true" aria-label="Demo inbox" onClick={(e) => e.stopPropagation()}>
        <header className="inbox-head">
          <div>
            <h2>Demo inbox</h2>
            <p className="small-text muted">Every email this prototype would send lands here. Nothing actually leaves your browser.</p>
          </div>
          <button ref={closeBtn} className="btn quiet small" onClick={onClose} aria-label="Close inbox">×</button>
        </header>
        <div className="row inbox-filter" role="group" aria-label="Show">
          {([['all', 'All'], ['supplier', 'To suppliers'], ['coastline', 'To Coastline']] as [Filter, string][]).map(([k, label]) => (
            <button key={k} className="chip" aria-pressed={filter === k} onClick={() => { setFilter(k); setOpenId(undefined) }}>
              {label} <span className="muted">{mail.filter((m) => k === 'all' || m.audience === k).length}</span>
            </button>
          ))}
        </div>
        <div className="inbox-body">
          <ul className="inbox-list">
            {shown.map((m) => (
              <li key={m.id}>
                <button className={`inbox-item ${m.read ? '' : 'unread'}`} aria-current={open?.id === m.id ? 'true' : undefined} onClick={() => setOpenId(m.id)}>
                  <span className="inbox-to">To {m.toName}<span className="muted">{m.at}</span></span>
                  <b>{m.subject}</b>
                </button>
              </li>
            ))}
            {!shown.length && <li className="muted small-text" style={{ padding: 16 }}>No emails here yet. Invite a supplier to send the first one.</li>}
          </ul>
          {open ? (
            <article className="email" aria-label={open.subject}>
              <div className="email-meta small-text">
                <div><span className="muted">From</span> Coastline Living &lt;onboarding@coastline-example.com&gt;</div>
                <div><span className="muted">To</span> {open.toName} &lt;{open.to}&gt;</div>
                <div><span className="muted">Sent</span> {open.at}</div>
              </div>
              <h3 className="email-subject">{open.subject}</h3>
              <EmailFrame m={open} onCta={() => onOpen(open.cta!.open)} />
              {open.cta?.open.kind === 'setup' && <p className="small-text muted">In the real product this button is a single-use sign-in link. Here it signs you in as that supplier.</p>}
            </article>
          ) : <div />}
        </div>
      </aside>
    </div>
  )
}

/** The email as real email HTML (React Email), in a frame so its styles stay its own. The button opens the demo step. */
function EmailFrame({ m, onCta }: { m: Mail; onCta: () => void }) {
  const [html, setHtml] = useState('')
  const [failed, setFailed] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    let live = true
    setFailed(false)
    loadRenderer()
      .then(([{ renderToStaticMarkup }, { CoastlineEmail }]) => '<!DOCTYPE html>' + renderToStaticMarkup(<CoastlineEmail m={m} origin={location.origin} />))
      .then((h) => live && setHtml(h), () => live && setFailed(true))
    return () => { live = false }
  }, [m])
  const wire = () => {
    const doc = frame.current?.contentDocument
    if (!doc || !frame.current) return
    frame.current.style.height = `${doc.documentElement.scrollHeight}px`
    doc.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest('a')
      if (!a) return
      e.preventDefault()
      if (a.dataset.cta) onCta()
    })
  }
  if (failed) return <p className="err-line small-text" role="alert">This page was updated since you opened it, so we can’t show the email. Reload the page to see it (the demo starts over).</p>
  if (!html) return <p className="muted small-text">Loading the email…</p>
  return <iframe ref={frame} className="email-frame" title={m.subject} srcDoc={html} sandbox="allow-same-origin" onLoad={wire} />
}
