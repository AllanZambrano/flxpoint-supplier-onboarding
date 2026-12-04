import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

export function Lock() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

export function Check({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Marks where real security work would matter in the shipped product. */
export function SecurityNote({ children }: { children: ReactNode }) {
  return <div className="note"><Lock /><span>{children}</span></div>
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Esc in a text field only leaves the field (it often just closes an autofill popup); it never throws away what was typed.
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const a = document.activeElement
      const typing = a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement || (a instanceof HTMLInputElement && !['checkbox', 'radio', 'file', 'button', 'submit'].includes(a.type))
      if (typing) { box.current?.focus(); return } // first Esc leaves the field but stays in the dialog; the next one closes it
      onClose()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 14 }}>{title}</h2>
        {children}
      </div>
    </div>
  )
}

export function Toast({ text, onDone }: { text: string; onDone: () => void }) {
  const done = useRef(onDone)
  done.current = onDone
  // keyed on text only: the supplier clock re-renders every second, which would otherwise restart this timer
  useEffect(() => { const t = setTimeout(() => done.current(), 3200); return () => clearTimeout(t) }, [text])
  return <div className="toast" role="status">{text}</div>
}

export function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

export const usd = (n: number | null | undefined) => (n == null ? '—' : `$${n.toFixed(2)}`)

export function Spinner() {
  return <span className="spinner" aria-hidden="true" />
}

/** A button that shows a short working state before acting, like a real network call would. */
export function BusyButton({ busyText, ms = 900, onClick, children, disabled, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { busyText: string; ms?: number; onClick: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <button {...rest} disabled={disabled || busy} aria-busy={busy} onClick={() => {
      setBusy(true)
      setTimeout(() => { setBusy(false); onClick() }, ms)
    }}>
      {busy ? <span className="busy"><Spinner />{busyText}</span> : children}
    </button>
  )
}

/** Shows each check running in turn, then hands over. Mocked timing for the prototype. */
export function Progress({ lines, onDone, ms = 650 }: { lines: string[]; onDone: () => void; ms?: number }) {
  const [n, setN] = useState(0)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    if (n >= lines.length) { const t = setTimeout(() => done.current(), 250); return () => clearTimeout(t) }
    const t = setTimeout(() => setN(n + 1), ms)
    return () => clearTimeout(t)
  }, [n, lines.length, ms])
  return (
    <div className="card progress" role="status" aria-live="polite">
      {lines.map((l, i) => (
        <p key={l} className={i < n ? 'done' : i === n ? 'now' : 'later'}>
          {i < n ? <span className="tick"><Check /></span> : i === n ? <Spinner /> : <span className="dot" />}
          {l}
        </p>
      ))}
    </div>
  )
}

/** Hover or focus to explain a term. Wraps its child, or shows a small "i" when there is none. */
export function Tip({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <span className={`tipwrap ${children ? '' : 'icon'}`} tabIndex={0}>
      {children ?? <span className="info" aria-hidden="true">i</span>}
      <span role="tooltip" className="tip wide">{text}</span>
    </span>
  )
}

export function Wordmark() {
  return (
    <div className="wordmark">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <circle cx="13" cy="13" r="12" fill="#3f62ec" />
        <path d="M5 15c2.5-2 5.5-2 8 0s5.5 2 8 0" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        <path d="M5 10.5c2.5-2 5.5-2 8 0s5.5 2 8 0" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".55" />
      </svg>
      Coastline Living
    </div>
  )
}
