import { useState } from 'react'
import type { Issue } from './lib/accounts'
import type { Supplier } from './lib/data'
import { BusyButton, Spinner } from './ui'

interface Diagnosis { summary: string; next_step: string; message_subject: string; message_body: string }
type Found = Issue & { file?: string; line?: number }

/** Built-in summary for when the AI endpoint isn't connected, so the demo never dead-ends. */
function builtIn(s: Supplier, issues: Found[]): Diagnosis {
  const blocking = issues.filter((i) => i.level === 'error')
  const first = s.waitingOn.replace(/ \(.*\)/, '')
  return {
    summary: blocking.length
      ? `${s.name}'s latest file has ${blocking.length} problem${blocking.length > 1 ? 's' : ''} that stop Flxpoint from reading it, so nothing has imported. ${issues.length - blocking.length} more ${issues.length - blocking.length === 1 ? 'is a warning' : 'are warnings'}.`
      : `${s.name} has ${issues.length} warning${issues.length === 1 ? '' : 's'}; nothing is blocked.`,
    next_step: `Send ${s.waitingOn} the list of fixes below in one message.`,
    message_subject: `Coastline setup: ${issues.length} fix${issues.length === 1 ? '' : 'es'} before we can go live`,
    message_body: `Hi ${first},\n\nThanks for sending your test file. Before we can go live, please fix these:\n\n${issues.map((i, n) => `${n + 1}. ${i.title}${i.line ? ` (line ${i.line})` : ''} ${i.fix}`).join('\n')}\n\nOnce a corrected file lands in your folder, it's checked automatically and we'll take it from there.\n\nThanks,\nDana, Coastline Living`,
  }
}

export function DiagnoseCard({ s, stage, issues, onSend }: { s: Supplier; stage: string; issues: Found[]; onSend: (to: string, text: string) => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [d, setD] = useState<Diagnosis | null>(null)
  const [source, setSource] = useState<'ai' | 'builtin'>('ai')
  const [note, setNote] = useState('')
  const [body, setBody] = useState('')
  const [sent, setSent] = useState(false)

  const run = async () => {
    setState('busy')
    let out: Diagnosis
    try {
      const r = await fetch('/api/diagnose', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          supplier: s.name, contact: s.contact, waitingOn: s.waitingOn, stage, method: s.path ?? 'not chosen',
          lastActivity: s.lastActivity, requirements: `${s.req.fields.join(', ')}; stock ${s.req.frequency}; ships within ${s.req.handlingDays} days`,
          issues: issues.map(({ level, title, fix, code, line }) => ({ level, title, fix, code, line })),
        }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error)
      out = j; setSource('ai'); setNote('')
    } catch (e) {
      out = builtIn(s, issues); setSource('builtin'); setNote(e instanceof Error ? e.message : '')
    }
    setD(out); setBody(out.message_body); setState('done')
  }

  if (state === 'idle') return (
    <div className="ai-card idle">
      <div><b>Explain this and draft the fix</b><span className="small-text muted">Claude reads every issue and writes one message to {s.waitingOn} that covers all of them.</span></div>
      <button className="btn small" onClick={run}><Spark />Explain with AI</button>
    </div>
  )
  if (state === 'busy') return <div className="ai-card"><p className="busy small-text"><Spinner />Reading {issues.length} issues and the file…</p></div>
  return (
    <div className="ai-card stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className={`pill ${source === 'ai' ? 'ai' : ''}`}>{source === 'ai' ? <><Spark />Written by Claude</> : 'Built-in summary'}</span>
        <button className="btn quiet small" onClick={run}>Try again</button>
      </div>
      {source === 'builtin' && <p className="small-text muted">AI isn’t connected here{note && note !== 'AI is not connected' ? ` (${note})` : ''}, so this is the built-in summary. Add an Anthropic API key to turn it on.</p>}
      <p>{d!.summary}</p>
      <p className="small-text"><b>Next step:</b> {d!.next_step}</p>
      <label className="field">Message to {s.waitingOn} · {d!.message_subject}
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={9} />
      </label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn secondary small" onClick={() => navigator.clipboard?.writeText(body)}>Copy</button>
        {sent ? <span className="pill ok">Sent to {s.waitingOn}</span> : <BusyButton className="btn small" busyText="Sending…" ms={900} onClick={() => { onSend(s.waitingOn, body); setSent(true) }}>Send to {s.waitingOn}</BusyButton>}
      </div>
    </div>
  )
}

function Spark() {
  return <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" style={{ marginRight: 5, verticalAlign: -2 }}><path d="M8 0l1.8 6.2L16 8l-6.2 1.8L8 16l-1.8-6.2L0 8l6.2-1.8z" fill="currentColor" /></svg>
}
