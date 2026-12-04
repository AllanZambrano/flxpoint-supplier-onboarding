import { useState } from 'react'
import { checkLogin, DEMO_PASS, DEMO_USER, type Session } from './lib/auth'
import type { Supplier } from './lib/data'
import { BusyButton, Lock, Wordmark } from './ui'

/** Sign-in page: Coastline's team gets the supplier dashboard; a supplier gets only their own setup. */
export function Login({ suppliers, onSignIn, onInbox, unread }: { suppliers: Supplier[]; onSignIn: (s: Session) => void; onInbox: () => void; unread: number }) {
  const [role, setRole] = useState<'coastline' | 'supplier'>('coastline')
  const [company, setCompany] = useState(suppliers[0]?.id ?? '')
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const picked = suppliers.find((s) => s.id === company)

  const submit = () => {
    if (!checkLogin(user, pass)) { setError('That username or password isn’t right. Check both and try again.'); return }
    onSignIn(role === 'coastline' ? { role, name: 'Dana Ruiz' } : { role, name: picked!.contact.replace(/ \(.*\)/, ''), supplierId: company })
  }

  return (
    <main className="login">
      <section className="hero-card login-hero">
        <svg className="hero-card-waves" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
          {[40, 75, 110, 145, 180].map((y, i) => <path key={y} d={`M0 ${y}c50-30 100-30 150 0s100 30 150 0 100-30 150 0`} fill="none" stroke="#fff" strokeWidth="2" opacity={0.08 + i * 0.03} />)}
        </svg>
        <p className="hero-card-kicker">Coastline Living · Supplier portal</p>
        <h1>Sell through Coastline in minutes, not weeks.</h1>
        <ul className="login-points">
          <li><b>Suppliers</b> connect products, orders and tracking in one sitting, with every problem explained on the page.</li>
          <li><b>Coastline’s team</b> sees who’s stuck, why, and what to send them.</li>
          <li><b>No passwords by email.</b> Connection details only ever go into this portal.</li>
        </ul>
        <p className="login-powered">Powered by <b>FLXPOINT</b></p>
      </section>

      <section className="card login-card" aria-labelledby="login-h">
        <Wordmark />
        <h2 id="login-h">Sign in</h2>
        <div className="tabs login-tabs" role="tablist" aria-label="Who’s signing in">
          <button role="tab" className="tab" aria-selected={role === 'coastline'} onClick={() => { setRole('coastline'); setError('') }}>Coastline team</button>
          <button role="tab" className="tab" aria-selected={role === 'supplier'} onClick={() => { setRole('supplier'); setError('') }}>Supplier</button>
        </div>
        <form className="stack" onSubmit={(e) => e.preventDefault()}>
          {role === 'supplier' && (
            <label className="field">Your company
              <select value={company} onChange={(e) => setCompany(e.target.value)}>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          )}
          <label className="field">Username<input value={user} onChange={(e) => { setUser(e.target.value); setError('') }} autoComplete="username" autoFocus /></label>
          <label className="field">Password
            <span className="pw">
              <input type={show ? 'text' : 'password'} value={pass} onChange={(e) => { setPass(e.target.value); setError('') }} autoComplete="current-password" />
              <button type="button" className="btn quiet small" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
            </span>
          </label>
          {error && <p className="err-line" role="alert">{error}</p>}
          <BusyButton type="submit" className="btn login-submit" busyText="Signing in…" ms={800} disabled={!user || !pass} onClick={submit}>
            {role === 'coastline' ? 'Sign in to the dashboard' : `Sign in to ${picked?.name ?? 'your'} setup`}
          </BusyButton>
        </form>
        <div className="demo-creds">
          <Lock />
          <div>
            <b>Test account</b>
            <span>Every account in this prototype uses <code>{DEMO_USER}</code> / <code>{DEMO_PASS}</code>.</span>
          </div>
          <button type="button" className="btn secondary small" onClick={() => { setUser(DEMO_USER); setPass(DEMO_PASS); setError('') }}>Fill in</button>
        </div>
        <p className="small-text muted">In the real product, suppliers sign in from a single-use link in their invite. No password to remember. <button className="btn quiet small" onClick={onInbox}>Open the demo inbox{unread ? ` (${unread} unread)` : ''}</button></p>
      </section>
    </main>
  )
}

/** What a supplier sees after Coastline turns off their setup link. */
export function LinkOff({ name, onSignOut }: { name: string; onSignOut: () => void }) {
  return (
    <main className="page" style={{ display: 'grid', placeItems: 'center', flex: 1 }}>
      <div className="card stack" style={{ maxWidth: 520, textAlign: 'center', padding: 36 }}>
        <span className="linkoff-icon" aria-hidden="true"><Lock /></span>
        <h1 style={{ fontSize: '1.7rem' }}>This setup link is turned off</h1>
        <p className="muted">Coastline Living turned off access to {name}’s setup. Your answers so far are saved. If you need to keep going, ask Dana Ruiz for a new link at dana@coastline-example.com.</p>
        <button className="btn secondary" style={{ justifySelf: 'center' }} onClick={onSignOut}>Sign out</button>
      </div>
    </main>
  )
}
