import { useEffect, useRef, useState } from 'react'
import { rowsToCsv, type ListRow, type ReadList } from './lib/price-list'
import { loadSample } from './Engine'
import { Spinner } from './ui'

export type Source = { kind: 'pdf' | 'image'; file: File } | { kind: 'text'; name: string; text: string }

const IMAGE = /\.(png|jpe?g|webp|gif)$/i
const IMAGE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }
/** Which uploads go to the AI reader. A CSV never does: code reads it in the browser. Other images (HEIC, TIFF) get a plain message. */
export const aiKind = (f: File): 'pdf' | 'image' | 'other-image' | null =>
  /\.pdf$/i.test(f.name) || f.type === 'application/pdf' ? 'pdf' : IMAGE.test(f.name) ? 'image' : f.type.startsWith('image/') || /\.(heic|heif|tiff?|bmp)$/i.test(f.name) ? 'other-image' : null
export const AI_ACCEPT = '.csv,text/csv,.pdf,application/pdf,.png,.jpg,.jpeg,.webp,.gif'
const MAX_BYTES = 5 * 1024 * 1024

const base64 = (f: File) => new Promise<string>((ok, fail) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).split(',')[1] ?? '')
  r.onerror = () => fail(r.error)
  r.readAsDataURL(f)
})

type Cells = { [K in keyof ListRow]: string }
const COLS: [keyof ListRow, string, boolean?][] = [['product', 'Product'], ['scent', 'Scent'], ['size', 'Size'], ['wholesale', 'Price to Coastline', true], ['retail', 'Suggested retail', true], ['inStock', 'In stock?'], ['notes', 'Notes']]
const toCells = (r: ListRow): Cells => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? '' : String(v)])) as Cells

/** Sends a PDF, photo or pasted email to Claude, then shows what it read for the supplier to check and approve. */
export function AiReader({ source, onUse, onCancel, onCsvSample }: { source: Source; onUse: (csv: string, name: string) => void; onCancel: () => void; onCsvSample: () => void }) {
  const [state, setState] = useState<{ busy: true } | { error: string; off: boolean; final?: boolean } | { read: ReadList }>({ busy: true })
  const [cells, setCells] = useState<Cells[]>([])
  const [tries, setTries] = useState(0)
  const started = useRef(-1)
  const name = source.kind === 'text' ? source.name : source.file.name

  useEffect(() => {
    if (started.current === tries) return // StrictMode runs effects twice in dev; one call per try
    started.current = tries
    setState({ busy: true })
    ;(async () => {
      if (source.kind !== 'text' && source.file.size > (source.kind === 'image' ? MAX_BYTES * 0.75 : MAX_BYTES))
        return setState({ error: `${name} is too big for us to read (over ${source.kind === 'image' ? '3.7' : '5'} MB). Try a smaller photo or PDF, or upload the spreadsheet (CSV).`, off: false, final: true })
      try {
        const body = source.kind === 'text'
          ? { kind: 'text', name, data: source.text }
          : { kind: source.kind, name, data: await base64(source.file), mediaType: source.kind === 'pdf' ? 'application/pdf' : IMAGE_TYPES[name.split('.').pop()!.toLowerCase()] }
        const r = await fetch('/api/price-list', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
        const j = await r.json().catch(() => ({ error: `Error ${r.status}` }))
        if (!r.ok) return setState({ error: j.error ?? `Error ${r.status}`, off: r.status === 503 || r.status === 404, final: r.status === 413 || r.status === 422 || r.status === 400 })
        if (!j.rows?.length) return setState({ error: `We couldn't find any products in ${name}. Check it's your price list, or upload the spreadsheet instead.`, off: false, final: true })
        setCells(j.rows.map(toCells))
        setState({ read: j })
      } catch {
        setState({ error: 'We couldn’t reach the reader. Check your connection and try again.', off: false })
      }
    })()
  }, [tries, source, name])

  if ('busy' in state) return (
    <div className="card row" style={{ justifyContent: 'space-between' }}>
      <p className="busy small-text" role="status"><Spinner />Reading {name} with Claude… this takes a few seconds.</p>
      <button className="btn quiet small" onClick={onCancel}>Cancel</button>
    </div>
  )

  if ('error' in state) return (
    <div className="issue error stack" role="alert">
      <h3>{state.off ? 'Reading PDFs, photos and emails needs AI, which isn’t switched on here' : 'We couldn’t read that one'}</h3>
      <p>{state.off ? 'Upload the spreadsheet (CSV) instead. In Excel or Google Sheets, choose File, then Save As (or Download), then CSV.' : state.error}</p>
      <div className="row">
        {!state.off && !state.final && <button className="btn small" onClick={() => setTries(tries + 1)}>Try again</button>}
        <button className="btn small secondary" onClick={onCsvSample}>Use my emailed price list (sample CSV)</button>
        <button className="btn quiet small" onClick={onCancel}>Choose a different file</button>
      </div>
    </div>
  )

  const { read } = state
  const unsure = (row: number, field: string) => read.unsure.find((u) => u.row === row && u.field === field)
  const label = (f: string) => COLS.find(([k]) => k === f)?.[1] ?? f
  const set = (i: number, k: keyof ListRow, v: string) => setCells(cells.map((c, n) => (n === i ? { ...c, [k]: v } : c)))
  const use = () => onUse(rowsToCsv({
    notes: read.notes,
    rows: cells.map((c) => ({ ...c, wholesale: c.wholesale.replace(/[$\s]/g, ''), retail: c.retail.replace(/[$\s]/g, '') })),
  }), name.replace(/\.[^.]+$/, '') + ' (read by Claude).csv')

  return (
    <div className="card stack">
      <div className="panel-title">
        <h2>We read {cells.length} products from {source.kind === 'text' ? 'your email' : source.kind === 'pdf' ? 'your PDF' : 'your photo'}. Check them before we use them.</h2>
        <span className="pill ai">Read by Claude</span>
      </div>
      <p className="small-text muted">
        Claude copied these from {name}; it doesn’t change prices. {read.unsure.length > 0 ? `It wasn’t sure about ${read.unsure.length} highlighted cell${read.unsure.length === 1 ? '' : 's'} (listed below the table). ` : ''}Edit anything that’s wrong, then use them.
      </p>
      {read.notes.length > 0 && (
        <div className="notice small-text"><b>Also on your list:</b><ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>{read.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>
      )}
      <div className="table-wrap" style={{ maxHeight: 360 }}>
        <table className="data edit">
          <thead><tr>{COLS.map(([k, label, num]) => <th key={k} className={num ? 'num' : ''}>{label}</th>)}</tr></thead>
          <tbody>
            {cells.map((c, i) => (
              <tr key={i}>
                {COLS.map(([k, label, num]) => {
                  const u = unsure(i, k)
                  return (
                    <td key={k} className={num ? 'num' : ''}>
                      <input className={u ? 'unsure' : ''} value={c[k]} title={u?.why} aria-label={`${label}, row ${i + 1}`} aria-invalid={u ? true : undefined}
                        aria-describedby={u ? `unsure-${i}-${k}` : undefined} inputMode={num ? 'decimal' : undefined} onChange={(e) => set(i, k, e.target.value)} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {read.unsure.length > 0 && (
        <ul className="small-text" style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>
          {read.unsure.map((u) => <li key={`${u.row}-${u.field}`} id={`unsure-${u.row}-${u.field}`}><b>{cells[u.row]?.product}, {label(u.field).toLowerCase()}:</b> {u.why}</li>)}
        </ul>
      )}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn quiet" onClick={onCancel}>Choose a different file</button>
        <button className="btn" onClick={use}>Use these {cells.length} products</button>
      </div>
    </div>
  )
}

/** Paste the email from your sales rep instead of uploading a file. */
export function PasteBox({ onRead, onCancel, sample }: { onRead: (text: string) => void; onCancel: () => void; sample: string }) {
  const [text, setText] = useState('')
  return (
    <div className="card stack">
      <label className="field">Paste the email or price list text
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the whole email. We'll find the products and prices in it." />
      </label>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button className="btn quiet small" onClick={() => loadSample(sample).then(setText)}>Paste my pricing email (sample)</button>
        <div className="row">
          <button className="btn quiet" onClick={onCancel}>Cancel</button>
          <button className="btn" disabled={!text.trim()} onClick={() => onRead(text)}>Read it with Claude</button>
        </div>
      </div>
    </div>
  )
}
