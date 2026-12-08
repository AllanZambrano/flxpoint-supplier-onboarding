import { useEffect, useId, useRef, useState } from 'react'
import { Spinner } from './ui'

export type HelpContext = { step: number; stepName: string; path?: string; fields: string[]; frequency: string; handlingDays: number }
export type AskProps = { context: HelpContext; onAskDana: (q: string) => void; onOpenGuide: (section?: string) => void }
/** Any part of the page can ask the help chat a question: window.dispatchEvent(new CustomEvent(ASK_EVENT, { detail: { text } })). */
export const ASK_EVENT = 'coastline:ask'
export const askHelp = (text: string) => window.dispatchEvent(new CustomEvent(ASK_EVENT, { detail: { text } }))
const EXAMPLES = ['How do I share my Google Sheet?', 'What goes in the tracking file?']
type Msg = { role: 'user' | 'assistant'; text: string; section?: string | null; forDana?: boolean; question?: string; sent?: boolean }

/** Compact help chat. Sends only the last 6 messages and the step context; the server answers from the setup guide. */
export function AskBox({ context, onAskDana, onOpenGuide, initial }: AskProps & { initial?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [noAi, setNoAi] = useState(false)
  const [lastQ, setLastQ] = useState('')
  const id = useId()
  const live = useRef<HTMLDivElement>(null)
  // Keep the newest message in view.
  useEffect(() => { live.current?.scrollTo({ top: live.current.scrollHeight, behavior: 'smooth' }) }, [msgs.length, busy, err])
  const root = useRef<HTMLDivElement>(null)
  const sendRef = useRef<(q: string) => void>(() => {})
  sendRef.current = (q) => void send(q)
  const sentInitial = useRef(false)
  useEffect(() => { if (initial && !sentInitial.current) { sentInitial.current = true; sendRef.current(initial) } }, [initial])
  // Only the chat the person can see answers (the side panel on wide screens, the open sheet on phones).
  useEffect(() => {
    const f = (e: Event) => {
      if (!root.current?.getClientRects().length) return
      root.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      sendRef.current(String((e as CustomEvent).detail?.text ?? ''))
    }
    window.addEventListener(ASK_EVENT, f)
    return () => window.removeEventListener(ASK_EVENT, f)
  }, [])

  async function send(asked?: string) {
    const q = (asked ?? text).trim()
    if (!q || busy) return
    const next: Msg[] = [...msgs, { role: 'user', text: q }]
    setMsgs(next); setText(''); setErr(null); setNoAi(false); setLastQ(q); setBusy(true)
    try {
      const res = await fetch('/api/help', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: next.slice(-6).map(({ role, text }) => ({ role, text })), context }), signal: AbortSignal.timeout(25_000) })
      if (res.status === 503) { setNoAi(true); setErr('Our help isn’t switched on here. Ask Dana instead.'); return }
      if (res.status === 413) { setErr('That question is a bit long. Try a shorter one.'); return }
      if (!res.ok) throw new Error(String(res.status))
      const a = await res.json()
      setMsgs([...next, { role: 'assistant', text: String(a.answer), section: a.section ?? null, forDana: a.forDana === true, question: q }])
    } catch {
      setErr('We couldn’t answer that. Try again, or ask Dana.')
    } finally { setBusy(false) }
  }

  const ask = (i: number, q: string) => { onAskDana(q); setMsgs((m) => m.map((x, j) => (j === i ? { ...x, sent: true } : x))) }

  return (
    <div className="ask" ref={root}>
      <div className="ask-log" ref={live} role="log" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`ask-msg ${m.role}`}>
            <p>{m.text}</p>
            {m.role === 'assistant' && (
              <div className="ask-actions">
                {m.section && <button className="link small-text" onClick={() => onOpenGuide(m.section!)}>Read the guide</button>}
                {m.forDana && !m.sent && <button className="btn secondary small" onClick={() => ask(i, m.question!)}>Send to Dana</button>}
                {m.sent && <span className="small-text muted">Sent to Dana. She’ll reply by email.</span>}
              </div>
            )}
          </div>
        ))}
        {busy && <p className="ask-wait small-text muted"><Spinner /> Looking that up…</p>}
        {err && <p className="err-line" role="alert">{err}</p>}
        {noAi && <button className="btn secondary small" onClick={() => { onAskDana(lastQ); setNoAi(false); setErr('Sent to Dana. She’ll reply by email.') }}>Send to Dana</button>}
      </div>
      {!msgs.length && !busy && (
        <div className="ask-examples">
          {EXAMPLES.map((q) => <button key={q} type="button" className="chip" onClick={() => void send(q)}>{q}</button>)}
        </div>
      )}
      <form className="ask-form" onSubmit={(e) => { e.preventDefault(); void send() }}>
        <label htmlFor={`${id}-q`} className="sr-only">Ask a question about setup</label>
        <textarea id={`${id}-q`} rows={2} maxLength={1000} value={text} placeholder="Type your question" onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }} />
        <div className="ask-row">
          <span className="small-text muted">Answered by an AI service (Anthropic). It doesn’t see your files.</span>
          <button className="btn small" type="submit" disabled={busy || !text.trim()}>Send</button>
        </div>
      </form>
    </div>
  )
}

/** Floating button for screens too narrow to show the help panel. Opens the chat in a bottom sheet. */
export function AskFab(props: AskProps) {
  const [open, setOpen] = useState(false)
  const [initial, setInitial] = useState<string>()
  const wrap = useRef<HTMLDivElement>(null)
  // On phones the panel is hidden, so an "Ask about this" opens the sheet with the question.
  useEffect(() => {
    const f = (e: Event) => {
      if (open || !wrap.current?.getClientRects().length) return
      setInitial(String((e as CustomEvent).detail?.text ?? '')); setOpen(true)
    }
    window.addEventListener(ASK_EVENT, f)
    return () => window.removeEventListener(ASK_EVENT, f)
  }, [open])
  return (
    <div className="ask-fab-wrap" ref={wrap}>
      {open && (
        <div className="ask-sheet card" role="dialog" aria-label="Ask a question">
          <div className="ask-sheet-head"><b>Ask a question</b><button className="btn quiet small" onClick={() => { setOpen(false); setInitial(undefined) }} aria-label="Close">Close</button></div>
          <AskBox {...props} initial={initial} />
        </div>
      )}
      {!open && <button className="btn ask-fab" onClick={() => setOpen(true)}>Ask a question</button>}
    </div>
  )
}
