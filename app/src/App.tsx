import { Inbox } from './Inbox'
import { SEED_MAIL, poss, type Mail } from './lib/mail'
import { useCallback, useEffect, useRef, useState } from 'react'
import { SEED, SEED_ACTIVITY, type Activity, type Supplier } from './lib/data'
import { Retailer } from './Retailer'
import { Resources } from './Resources'
import { Login, LinkOff } from './Login'
import { loadSession, saveSession, type Session } from './lib/auth'
import { SupplierFlow } from './Supplier'
import { clearDemo, load, usePersisted } from './lib/persist'
import { Toast, Wordmark } from './ui'

type View = 'retailer' | 'resources' | string // or a supplier id

// Routes live in the URL hash so a refresh keeps your place: #/suppliers/summit/issues, #/resources/edi, #/setup/ridgeline
const readHash = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
const nav = (path: string) => { location.hash = `/${path}` }
const TITLES: Record<string, string> = { overview: 'Overview', uploads: 'Files and data', issues: 'Issues', activity: 'Activity' }


/** Suppliers with a setup page in this demo: the three scripted ones, open invites, and anyone invited during the session. */
const isDemo = (s: Supplier) => s.id === 'saltmarsh' || s.id === 'ridgeline' || s.id === 'summit' || s.status === 'invited' || !SEED.some((x) => x.id === s.id)

export default function App() {
  const [suppliers, setSuppliers] = usePersisted<Supplier[]>('suppliers', SEED)
  const [path, setPath] = useState(readHash)
  const [toast, setToast] = useState('')
  // A saved supplier session can point at someone no longer in the saved demo (Reset demo, or another browser); then start signed out.
  const [session, setSession] = useState<Session | null>(() => { const s = loadSession(); return s?.role === 'supplier' && !load<Supplier[]>('suppliers', SEED).some((x) => x.id === s.supplierId && isDemo(x)) ? null : s })
  useEffect(() => {
    const f = () => setPath(readHash())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const openGuide = useCallback((section?: string) => nav(`resources${section ? `/${section}` : ''}`), [])
  const setView = useCallback((v: View) => nav(v === 'retailer' ? 'suppliers' : v === 'resources' ? 'resources' : `setup/${v}`), [])
  const [run, setRun] = useState(0) // bump to reset every flow

  const [activity, setActivity] = usePersisted<Activity[]>('activity', SEED_ACTIVITY)
  const [inbox, setInbox] = usePersisted<Mail[]>('inbox', SEED_MAIL(SEED))
  const [inboxOpen, setInboxOpen] = useState(false)
  const sendMail = useCallback((m: Mail | Mail[]) => setInbox((l) => [...[m].flat(), ...l]), [])
  const markRead = useCallback((id: string) => setInbox((l) => l.map((m) => (m.id === id ? { ...m, read: true } : m))), [])
  const unread = inbox.filter((m) => !m.read).length
  const names = useRef(suppliers)
  names.current = suppliers

  const log = useCallback((who: string, text: string) => setActivity((a) => [{ who, text, when: 'Just now' }, ...a].slice(0, 12)), [])

  const update = useCallback((id: string, patch: Partial<Supplier>) => {
    setSuppliers((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)))
    const who = names.current.find((s) => s.id === id)?.name
    const text = patch.lastActivity
    // "Active just now" fires on every step; the feed only keeps real events.
    if (who && text && !text.startsWith('Active')) log(who, text.replace(/ just now/i, '').replace(/^Live since today/, 'went live').replace(/^(Sent|Reminder|Live|Fix|Setup|New|Paused|Resumed)/, (w) => w.toLowerCase()))
  }, [log])

  // The three scripted suppliers, any seeded invite, and anyone Dana invites during the demo (they stay in after they start).
  const demoSuppliers = suppliers.filter(isDemo)
  const [top, a, b] = path
  const supplierOnly = session?.role === 'supplier' ? session.supplierId : null
  // A supplier only ever sees their own setup and the guides.
  const view: View = !session ? 'login'
    : top === 'resources' ? 'resources'
    : supplierOnly ? supplierOnly
    : top === 'setup' && demoSuppliers.some((s) => s.id === a) ? a : 'retailer'
  // Keep the # in step with what's shown (signed out → login, supplier → their own setup).
  useEffect(() => {
    const want = view === 'login' ? '/login' : view === 'resources' ? null : view === 'retailer' ? (top === 'suppliers' ? null : '/suppliers') : `/setup/${view}`
    if (want && !location.hash.startsWith(`#${want}`)) history.replaceState(null, '', `#${want}`)
  }, [view, top])
  const signIn = (s: Session) => { saveSession(s); setSession(s); nav(s.role === 'coastline' ? 'suppliers' : `setup/${s.supplierId}`) }
  const signOut = () => { saveSession(null); setSession(null); nav('login') }
  const account = top === 'suppliers' && suppliers.some((s) => s.id === a) ? a : null
  const focus = top === 'resources' ? a : undefined

  // A supplier's setup fills exactly one screen: the frame stays put and only the step column scrolls.
  const inFlow = view !== 'login' && view !== 'retailer' && view !== 'resources' && !(supplierOnly && suppliers.find((s) => s.id === supplierOnly)?.linkActive === false)
  useEffect(() => { document.documentElement.classList.toggle('locked', inFlow) }, [inFlow])
  // Page top on every page change; the browser tab says where you are.
  useEffect(() => { if (!focus) window.scrollTo(0, 0) }, [view, focus])
  useEffect(() => {
    const who = (id?: string | null) => suppliers.find((s) => s.id === id)?.name
    document.title = view === 'login' ? 'Sign in · Coastline Living' : view === 'resources' ? `${supplierOnly ? 'Setup guide' : 'Resources'}${focus ? ` · ${focus === 'api' || focus === 'edi' ? focus.toUpperCase() : focus[0].toUpperCase() + focus.slice(1)}` : ''} · Coastline Living`
      : view !== 'retailer' ? `${who(view)} setup · Coastline Living`
      : account ? `${who(account)} · ${TITLES[b] ?? 'Overview'} · Suppliers` : 'Suppliers · Coastline Living'
  }, [view, focus, account, b, suppliers, supplierOnly])

  return (
    <>
      {view !== 'login' && <header className="appbar">
        <Wordmark />
        {session && (
          <nav className="topnav" aria-label="Main">
            <button aria-current={view !== 'resources' ? 'page' : undefined} onClick={() => setView(supplierOnly ?? 'retailer')}>{supplierOnly ? 'Your setup' : 'Suppliers'}</button>
            <button aria-current={view === 'resources' ? 'page' : undefined} onClick={() => openGuide()}>{supplierOnly ? 'Setup guide' : 'Resources'}</button>
          </nav>
        )}
        {session?.role === 'coastline' && view !== 'retailer' && view !== 'resources' && (
          <button className="btn secondary small back" onClick={() => setView('retailer')}>
            <span aria-hidden="true">←</span> Back to Coastline's supplier list
          </button>
        )}
        <button className="btn quiet small inbox-btn" onClick={() => setInboxOpen(true)} aria-label={`Demo inbox, ${unread} unread`}>
          Demo inbox{unread > 0 && <span className="badge">{unread}</span>}
        </button>
        {session && (
          <div className="usermenu">
            <span className="avatar" aria-hidden="true">{session.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</span>
            <span className="who"><b>{session.name}</b><span>{session.role === 'coastline' ? 'Coastline Living' : suppliers.find((s) => s.id === supplierOnly)?.name}</span></span>
            <button className="btn quiet small" onClick={signOut}>Sign out</button>
          </div>
        )}
      </header>}

      <div className="content">
      {view === 'login' && <Login suppliers={demoSuppliers} onSignIn={signIn} onInbox={() => setInboxOpen(true)} unread={unread} />}
      {supplierOnly && view === supplierOnly && suppliers.find((s) => s.id === supplierOnly)?.linkActive === false && <LinkOff name={suppliers.find((s) => s.id === supplierOnly)!.name} onSignOut={signOut} />}
      {view === 'retailer' && (
        <Retailer suppliers={suppliers} setSuppliers={setSuppliers} update={update} activity={activity} log={log} openAs={setView} notify={setToast} mail={sendMail}
          viewId={account} tab={b} openAccount={(id, t) => nav(id ? `suppliers/${id}${t && t !== 'overview' ? `/${t}` : ''}` : 'suppliers')} />
      )}
      {view === 'resources' && <Resources focus={focus} guide={supplierOnly ? (({ name, path }) => ({ name, method: path }))(suppliers.find((s) => s.id === supplierOnly)!) : undefined} />}
      {/* Flows stay mounted while hidden so switching views mid-demo keeps progress. */}
      {demoSuppliers.map((s) => (
        <div key={`${s.id}-${run}`} hidden={view !== s.id || (!!supplierOnly && (s.id !== supplierOnly || s.linkActive === false))}>
          <SupplierFlow supplier={s} update={update} notify={setToast} mail={sendMail} openGuide={openGuide} />
        </div>
      ))}
      </div>

      {view !== 'login' && <footer className="site-footer">
        <span>Coastline Living · Supplier setup <button className="btn quiet small" onClick={() => { clearDemo(); setSuppliers(SEED); setActivity(SEED_ACTIVITY); setInbox(SEED_MAIL(SEED)); setRun((r) => r + 1); nav('suppliers') }}>Reset demo</button></span>
        <span className="powered">Powered by <b>FLXPOINT</b></span>
      </footer>}
      {toast && <Toast text={toast} onDone={() => setToast('')} />}
      {inboxOpen && <Inbox mail={inbox} onClose={() => setInboxOpen(false)} onRead={markRead} onOpen={(o) => {
        // An email button stands in for a single-use sign-in link: it signs you in as whoever the email was for.
        setInboxOpen(false)
        const s = suppliers.find((x) => x.id === o.supplierId)
        if (!s) { setToast('This link has expired.'); return }
        if (o.kind === 'setup' && (!isDemo(s) || s.linkActive === false)) { setToast(s.linkActive === false ? `${poss(s.name)} setup link is turned off.` : `${s.name} has no setup left to open in this demo.`); return }
        if (o.kind === 'review') {
          if (session?.role !== 'coastline') signIn({ role: 'coastline', name: 'Dana Ruiz' })
          setTimeout(() => nav(`suppliers/${s.id}`), 0)
        } else {
          signIn({ role: 'supplier', name: s.contact.replace(/ \(.*\)/, ''), supplierId: s.id })
          if (o.as) setTimeout(() => window.dispatchEvent(new CustomEvent('coastline:act-as', { detail: { supplierId: s.id, as: o.as } })), 50)
        }
      }} />}
    </>
  )
}
