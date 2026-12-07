import { useEffect, useMemo, useRef, useState } from 'react'
import { columnsToAsk, MONEY_FIELDS, type ColumnMatch } from './lib/columns'
import { addedHeader, buildProducts, FIELDS, FILLABLE, fileProblem, findIssues, isResolved, money, readFile, rowName, suggestMapping, templateCsv, type FieldKey, type Issue, type Mapping, type ParsedFile, type Product } from './lib/feed'
import { MAX_FILL_ROWS } from './lib/fill'
import { load, save } from './lib/persist'
import { download, Spinner, Tip, usd } from './ui'

export async function loadSample(name: string) {
  return (await fetch(`/samples/${name}`)).text()
}

// Short headers keep the example table on one line; the tooltip carries the full name.
const SHORT: Partial<Record<FieldKey, string>> = { cost: 'Price to us', price: 'MSRP', qty: 'Qty', weight: 'Weight' }

/** Example of what Coastline needs, plus a template for suppliers starting from nothing. */
export function NeedsTable({ fields }: { fields: FieldKey[] }) {
  const f = FIELDS.filter((x) => fields.includes(x.key))
  return (
    <div className="stack">
      <div className="table-wrap needs-table">
        <table className="data">
          <thead><tr>{f.map((x) => <th key={x.key}>{SHORT[x.key] ?? x.label} <Tip text={`${x.label}: ${x.hint}`} /></th>)}</tr></thead>
          <tbody>
            <tr>{f.map((x) => <td key={x.key}>{x.example}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="small-text muted">
        Your columns can have any name and be in any order. We'll match them. Starting from nothing?{' '}
        <button className="btn quiet small" onClick={() => download('coastline-product-template.csv', templateCsv(fields))}>Download a template</button>
      </p>
    </div>
  )
}

/** `onRaw` gets first look at the file and returns true if it took it (e.g. a PDF or photo for the AI reader). */
export function Upload({ onFile, samples, hint = 'CSV exported from Excel, Google Sheets or your system.', onRaw, accept, extra }: { onFile: (text: string, name: string) => void; samples: { label: string; file: string }[]; hint?: string; onRaw?: (f: File) => boolean; accept?: string; extra?: React.ReactNode }) {
  const [over, setOver] = useState(false)
  const read = (f?: File) => f && !onRaw?.(f) && f.text().then((t) => onFile(t, f.name))
  return (
    <div className={`drop ${over ? 'over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); read(e.dataTransfer.files[0]) }}>
      <p style={{ fontWeight: 600 }}>Drop your file here, or</p>
      <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
        <label className="btn secondary" style={{ display: 'inline-block' }}>
          Choose a file
          <input type="file" hidden accept={accept} onChange={(e) => { read(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {samples.map((s) => (
          <button key={s.file} className="btn quiet" onClick={() => loadSample(s.file).then((t) => onFile(t, s.file))}>{s.label}</button>
        ))}
        {extra}
      </div>
      <p className="small-text muted" style={{ marginTop: 10 }}>{hint}</p>
    </div>
  )
}

/** Suggests the column matching, previews the result, and lists what to fix before going live. */
/** `sheet`: the rows come from a Google Sheet we keep reading, so answers and typed values must say they last beyond this read. */
export function MapAndFix({ file, fileName, required, onReady, confirmed, sheet = false, rememberAs }: { file: ParsedFile; fileName: string; required: FieldKey[]; onReady: (p: Product[]) => void; confirmed?: boolean; sheet?: boolean; rememberAs?: string }) {
  // The supplier's confirmed matches are kept: the same columns next time match instantly, with no AI call and no ticks.
  const columnsKey = [...file.headers].sort().join('|')
  const [again] = useState(() => { const m = rememberAs ? load<{ columns: string; map: Mapping } | null>(`${rememberAs}:matches`, null) : null; return m?.columns === columnsKey ? m.map : null })
  const [map, setMap] = useState<Mapping>(() => again ?? suggestMapping(file.headers))
  const remember = () => rememberAs && save(`${rememberAs}:matches`, { columns: columnsKey, map: Object.fromEntries(Object.entries(map).filter(([, h]) => h && file.headers.includes(h))) })
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [typing, setTyping] = useState<Set<string>>(new Set()) // cards where the supplier chose to type the values
  // Typed values per card, kept here so a card closed by "Hide" and reopened with "Change" still has them.
  const [drafts, setDrafts] = useState<Record<string, Record<number, string>>>({})
  const ai = useColumnHelp(file, map, setMap, required)
  const toCheck = MONEY_FIELDS.filter((k) => ai.filled[k] && !ai.checked[k])
  // Values typed or pasted on the page, by row index. A whole missing column becomes "SKU (added here)".
  const [edits, setEdits] = useState<Record<number, Record<string, string>>>({})
  const eff = useMemo<ParsedFile>(() => {
    const added = [...new Set(Object.values(edits).flatMap((e) => Object.keys(e)))].filter((h) => !file.headers.includes(h))
    return { ...file, headers: [...file.headers, ...added], rows: file.rows.map((r, i) => (edits[i] ? { ...r, ...edits[i] } : r)) }
  }, [file, edits])
  const saveFill = (i: Issue, values: Record<number, string>) => {
    const f = i.fill!, col = map[f.field] ?? addedHeader(f.field)
    setEdits((e) => { const n = { ...e }; for (const [row, v] of Object.entries(values)) n[+row] = { ...n[+row], [col]: v }; return n })
    if (!map[f.field]) { ai.release(f.field); setMap({ ...map, [f.field]: col }) }
  }
  const issues = useMemo(() => findIssues(eff, map, required), [eff, map, required])
  const products = useMemo(() => buildProducts(eff, map, issues, answers), [eff, map, issues, answers])
  const open = issues.filter((i) => !isResolved(i, answers))
  const auto = FIELDS.filter((f) => map[f.key]).length
  const shown = FIELDS.filter((f) => required.includes(f.key) || map[f.key])
  const first = eff.rows.find((r) => r[map.cost ?? ''] && r[map.qty ?? '']) ?? eff.rows[0]

  return (
    <div className="stack">
      <div className="card">
        <div className="panel-title">
          <h2>We matched your columns</h2>
          <span className="muted small-text">{fileName} · {file.rows.length} rows · {again ? 'matched like last time' : `${auto} of ${shown.length} matched automatically`}{ai.count ? ` · ${ai.count} suggested by us` : ''}</span>
        </div>
        <div role="status" aria-live="polite">
          {ai.state === 'busy' && <p className="busy small-text"><Spinner />We’re working out the {ai.asked} columns we couldn’t match… you can pick them yourself meanwhile.</p>}
          {ai.state === 'off' && <p className="small-text muted">We couldn’t suggest the rest automatically. Pick them below.</p>}
          {ai.state === 'done' && <p className="sr-only">We suggested {ai.count} column{ai.count === 1 ? '' : 's'}.</p>}
        </div>
        {shown.map((f) => {
          const sug = ai.filled[f.key], hint = ai.hints[f.key]
          return (
            <div className="map-row-wrap" key={f.key}>
              <div className="map-row">
                <b>{f.label}</b>
                <span className="muted" aria-hidden="true">←</span>
                <select aria-label={`Your column for ${f.label}`} aria-describedby={sug ? `why-${f.key}` : !map[f.key] && hint ? `hint-${f.key}` : undefined} value={map[f.key] ?? ''} onChange={(e) => { ai.release(f.key); setMap({ ...map, [f.key]: e.target.value || undefined }) }}>
                  <option value="">Not in my file</option>
                  {eff.headers.filter((h) => file.headers.includes(h) || h === map[f.key]).map((h) => <option key={h}>{h}</option>)}
                </select>
                <span className="ex">{map[f.key] ? `e.g. ${first?.[map[f.key]!] || '(blank)'}` : ''}</span>
                {sug ? <span className="pill ai">Suggested</span> : map[f.key] ? <span className="pill ok">Matched</span> : required.includes(f.key) ? <span className="pill warn">Needed</span> : <span className="pill">Optional</span>}
              </div>
              {sug && (
                <div className="map-why small-text">
                  <span id={`why-${f.key}`} className="muted">{sug.why}</span>
                  {MONEY_FIELDS.includes(f.key) && (
                    <label className="looks-right"><input type="checkbox" aria-label={`Looks right: ${f.label} from ${map[f.key]}`} checked={!!ai.checked[f.key]} onChange={(e) => ai.check(f.key, e.target.checked)} /> Looks right</label>
                  )}
                </div>
              )}
              {!map[f.key] && hint && (
                <div className="map-why small-text">
                  <span className="muted" id={`hint-${f.key}`}>Maybe <b>{hint.header}</b>? {hint.why}</span>
                  <button className="btn quiet small" aria-label={`Use ${hint.header} for ${f.label}`} onClick={() => ai.takeHint(f.key)}>Use it</button>
                </div>
              )}
            </div>
          )
        })}
        {ai.state === 'done' && <p className="small-text muted" style={{ marginTop: 10 }}>To match the last few columns, we sent an AI service (Anthropic) the column names and 5 example values each, not the whole file.</p>}
      </div>

      <div>
        <div className="panel-title">
          <h2>{open.length ? 'Before this goes live' : 'Everything checks out'}</h2>
          <span className="muted small-text">{open.length ? `${open.length} ${open.length === 1 ? 'thing' : 'things'} to decide` : 'All answered'}</span>
        </div>
        <div className="stack">
          {issues.map((i) => {
            const done = isResolved(i, answers)
            const picked = i.options.find((o) => o.id === answers[i.id])
            const table = !!i.fill && (FILLABLE.includes(i.fill.field) || typing.has(i.id))
            return (
              <div key={i.id} className={`issue ${done ? 'resolved' : i.blocking ? '' : 'check'}`}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <h3>{i.title}</h3>
                  {done ? <span className="pill ok">{picked!.label}</span> : <span className={`pill ${i.blocking ? 'warn' : ''}`}>{i.blocking ? 'Blocks these products' : 'Worth a look'}</span>}
                </div>
                {!done && <p>{i.detail}</p>}
                {!done && table && <FillTable key={i.id} issue={i} file={eff} map={map} sheet={sheet} draft={drafts[i.id] ?? {}} setDraft={(f) => setDrafts((d) => ({ ...d, [i.id]: f(d[i.id] ?? {}) }))} onSave={(v) => saveFill(i, v)} />}
                {!done && !table && i.rows.length > 0 && <div className="skus">Affects {i.rows.slice(0, 8).join(', ')}{i.rows.length > 8 ? ` and ${i.rows.length - 8} more` : ''}</div>}
                <div className="row">
                  {!done && i.options.map((o, n) => (
                    <button key={o.id} className={`btn small ${n || table ? 'secondary' : ''}`} onClick={() => setAnswers({ ...answers, [i.id]: o.id })}>{o.label}</button>
                  ))}
                  {!done && i.fill && !table && <button className="btn quiet small" onClick={() => setTyping(new Set([...typing, i.id]))}>Type the right {noun(i.fill.field, i.fill.rows.length > 1)}</button>}
                  {done && <button className="btn quiet small" onClick={() => { const a = { ...answers }; delete a[i.id]; setAnswers(a) }}>Change</button>}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="card">
        <div className="panel-title">
          <h2>Preview: how Coastline will see your products</h2>
          <span className="muted small-text">First 6 of {products.length}</span>
        </div>
        <ProductPreview products={products.slice(0, 6)} />
      </div>

      <div className={`ready ${open.length ? 'blocked' : ''}`}>
        <div>
          <b>{open.length ? `Answer ${open.length} more to continue` : toCheck.length ? `Check the ${toCheck.length} price column${toCheck.length === 1 ? '' : 's'} we suggested` : `${products.length} products ready to go live`}</b>
          <p className="small-text muted">{open.length ? 'Each one takes a click.' : toCheck.length ? 'Tick “Looks right” next to each, or pick a different column.' : sheet ? 'Your answers apply every time we read your sheet, so you won’t be asked again.' : 'We’ll read your file on the schedule you pick next.'}</p>
        </div>
        {confirmed ? <span className="pill ok">Confirmed</span> : <button className="btn" disabled={open.length > 0 || toCheck.length > 0 || ai.state === 'busy'} onClick={() => { remember(); onReady(products) }}>Continue</button>}
      </div>
    </div>
  )
}

const NOUN: Partial<Record<FieldKey, [string, string]>> = { sku: ['SKU', 'SKUs'], title: ['product name', 'product names'], qty: ['quantity', 'quantities'], cost: ['price', 'prices'], map: ['MAP', 'MAPs'], upc: ['UPC', 'UPCs'] }
const noun = (k: FieldKey, plural: boolean) => (NOUN[k] ?? ['value', 'values'])[plural ? 1 : 0]

/** A mini spreadsheet for values missing from the file: the product's name plus only the missing column. */
function FillTable({ issue, file, map, sheet, draft, setDraft, onSave }: { issue: Issue; file: ParsedFile; map: Mapping; sheet: boolean; draft: Record<number, string>; setDraft: (f: (d: Record<number, string>) => Record<number, string>) => void; onSave: (values: Record<number, string>) => void }) {
  const { field, rows } = issue.fill!
  const label = FIELDS.find((f) => f.key === field)!.label
  const col = map[field]
  const [pasted, setPasted] = useState<Set<number>>(new Set())
  const [paste, setPaste] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const names = rows.map((i) => ({ id: i, name: rowName(file.rows[i], map, file.headers, field) }))
  const draftRef = useRef(draft)
  draftRef.current = draft
  // SKUs must be unique: against the rest of the file and against each other.
  const taken = field === 'sku' && map.sku ? new Set(file.rows.filter((_, i) => !rows.includes(i)).map((r) => r[map.sku!]?.trim().toLowerCase()).filter(Boolean)) : new Set<string>()
  const problem = (id: number) => {
    const v = (draft[id] ?? '').trim()
    if (!v) return 'Needed'
    if (field === 'sku' && taken.has(v.toLowerCase())) return 'Already used by another product'
    if (field === 'sku' && rows.some((o) => o !== id && (draft[o] ?? '').trim().toLowerCase() === v.toLowerCase())) return 'Used twice here'
    if (field === 'qty' && !/^\d+$/.test(v)) return 'Use a whole number, like 12'
    if ((field === 'cost' || field === 'price' || field === 'map') && money(v) === null) return 'Use a price, like 12.50'
    if (field === 'upc' && !/^\d{8,14}$/.test(v)) return 'Use the full barcode digits'
    return ''
  }
  // Save what's filled in; rows left empty stay in the card for its other options.
  const typed = rows.filter((id) => (draft[id] ?? '').trim())
  const bad = typed.filter((id) => problem(id))
  const empty = names.filter((n) => !(draft[n.id] ?? '').trim())
  const readPaste = async () => {
    setBusy(true); setMsg('')
    try {
      const r = await fetch('/api/fill', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ field, label, rows: empty.slice(0, MAX_FILL_ROWS).map((n) => ({ id: n.id, name: n.name.slice(0, 200) })), text: paste }), signal: AbortSignal.timeout(25_000) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(r.status === 503 ? 'Filling in from a paste isn’t switched on here. Type them in instead.' : r.status === 413 ? j.error : 'We couldn’t read that. Type them in instead.')
      const got: { id: number; value: string }[] = j.values
      const typedMeanwhile = new Set(Object.entries(draftRef.current).filter(([, v]) => v.trim()).map(([k]) => +k))
      const fresh = got.filter((v) => !typedMeanwhile.has(v.id)) // never overwrite what the supplier typed while we were reading
      setDraft((d) => { const n = { ...d }; for (const v of fresh) n[v.id] = v.value; return n })
      setPasted((p) => new Set([...p, ...fresh.map((v) => v.id)]))
      const left = empty.length - got.length
      setMsg(fresh.length ? `Filled in ${fresh.length} from what you pasted. Check them${left > 0 ? `; ${left} still need${left === 1 ? 's' : ''} a value` : ''}.` : 'We couldn’t find any of these in what you pasted. Type them in instead.')
      setPaste(null)
    } catch (e) {
      // Our own messages only; a timeout or a broken reply gets the plain fallback.
      setMsg(e instanceof Error && /Type them in|too much text/i.test(e.message) ? e.message : 'We couldn’t read that. Type them in instead.')
    }
    setBusy(false)
  }
  return (
    <div className="fill stack">
      <table className="data fill-table">
        <thead><tr><th>Product</th>{!FILLABLE.includes(field) && <th>In your file</th>}<th>{label}</th></tr></thead>
        <tbody>
          {names.map(({ id, name }) => {
            const p = draft[id] !== undefined ? problem(id) : ''
            return (
              <tr key={id}>
                <td>{name}</td>
                {!FILLABLE.includes(field) && <td className="muted">{file.rows[id][col ?? ''] || 'blank'}</td>}
                <td>
                  <input aria-label={`${label} for ${name}`} aria-invalid={!!p} aria-describedby={p ? `fill-${field}-${id}` : undefined} className={pasted.has(id) ? 'pasted' : ''} value={draft[id] ?? ''} onChange={(e) => { const v = e.target.value; setDraft((d) => ({ ...d, [id]: v })); setPasted((s) => { const n = new Set(s); n.delete(id); return n }) }} />
                  {p && <span className="err-line small-text" id={`fill-${field}-${id}`}>{p}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {paste === null
        ? empty.length > 0 && <p className="small-text muted">Have them somewhere else, like an email or a list? <button className="link" onClick={() => setPaste('')}>Paste them and we’ll fill them in</button></p>
        : (
          <div className="stack">
            <label className="field">Paste the text with your {noun(field, true)}<textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} /></label>
            <div className="row">
              <button className="btn small" disabled={!paste.trim() || busy} onClick={readPaste}>{busy ? <><Spinner />Reading…</> : 'Fill them in'}</button>
              <button className="btn quiet small" onClick={() => setPaste(null)}>Cancel</button>
              {field === 'sku' && <button className="btn quiet small" onClick={() => loadSample('ridgeline-distribution_sku-note.txt').then(setPaste)}>Paste a sample note</button>}
            </div>
            <p className="small-text muted">We only use values that appear in what you paste, and you check them before saving. Pasted text is read by an AI service (Anthropic).</p>
          </div>
        )}
      <div role="status" aria-live="polite" className="small-text">{msg}</div>
      <div className="row">
        <button className="btn small" disabled={!typed.length || bad.length > 0} onClick={() => onSave(Object.fromEntries(typed.map((id) => [id, draft[id].trim()])))}>Save {typed.length ? `${typed.length} ` : ''}{noun(field, typed.length !== 1)}</button>
        {bad.length > 0 ? <span className="small-text muted">{bad.length} {bad.length === 1 ? 'needs' : 'need'} a fix</span> : typed.length > 0 && typed.length < rows.length && <span className="small-text muted">The {rows.length - typed.length} left empty stay in this card</span>}
      </div>
      {sheet && <p className="small-text muted">We keep what you save here and use it until your sheet has its own value. Add them to your sheet when you can.</p>}
    </div>
  )
}

/**
 * After code matching, asks Claude about needed columns code couldn't match. High and medium answers fill the dropdown
 * (marked, with the reason); low ones only show as a "Maybe?" hint. Never blocks: the dropdowns work the whole time.
 */
function useColumnHelp(file: ParsedFile, map: Mapping, setMap: (m: Mapping) => void, required: FieldKey[]) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'off'>('idle')
  const [asked, setAsked] = useState(0)
  const [filled, setFilled] = useState<Partial<Record<FieldKey, ColumnMatch>>>({})
  const [hints, setHints] = useState<Partial<Record<FieldKey, ColumnMatch>>>({})
  const [checked, setChecked] = useState<Partial<Record<FieldKey, boolean>>>({})
  const ran = useRef(false)
  const latest = useRef(map)
  latest.current = map
  const touched = useRef(new Set<FieldKey>()) // fields the supplier set themselves, even to "Not in my file"
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    const ask = columnsToAsk(file, latest.current, required)
    if (!ask) return
    setAsked(ask.columns.length); setState('busy')
    // 15 s cap: Continue waits for the answer, so a slow call must never hold the supplier up for long
    fetch('/api/columns', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ask), signal: AbortSignal.timeout(15_000) })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j.matches as ColumnMatch[] })
      .then((matches) => {
        const next = { ...latest.current }, used = new Set(Object.values(next)), took: typeof filled = {}
        for (const m of matches) if (m.confidence !== 'low' && !next[m.field] && !touched.current.has(m.field) && !used.has(m.header)) {
          next[m.field] = m.header; used.add(m.header); took[m.field] = m
        }
        setMap(next)
        setFilled(took) // only what actually landed: the supplier may have picked some columns while waiting
        setHints(Object.fromEntries(matches.filter((m) => m.confidence === 'low' && !next[m.field]).map((m) => [m.field, m])))
        setState('done')
      })
      .catch(() => setState('off'))
  }, [file, required, setMap])
  const drop = <T,>(o: Partial<Record<FieldKey, T>>, k: FieldKey) => { const c = { ...o }; delete c[k]; return c }
  return {
    state, asked, filled, hints, checked,
    count: Object.keys(filled).length,
    check: (k: FieldKey, v: boolean) => setChecked({ ...checked, [k]: v }),
    /** Picking a column yourself counts as checking it. */
    release: (k: FieldKey) => { touched.current.add(k); setFilled((f) => drop(f, k)); setHints((h) => drop(h, k)) },
    /** Taking a "Maybe?" hint is still Claude's guess, and one code doubted: a money column still needs the tick. */
    takeHint: (k: FieldKey) => {
      const h = hints[k]!
      touched.current.add(k)
      setMap({ ...latest.current, [k]: h.header })
      setFilled((f) => ({ ...f, [k]: h })); setChecked((c) => ({ ...c, [k]: false })); setHints((x) => drop(x, k))
    },
  }
}

export function FileProblem({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="issue" role="alert">
      <h3>We couldn't use that file</h3>
      <p>{text}</p>
      <button className="btn small" onClick={onRetry}>Upload another file</button>
    </div>
  )
}

export function ProductPreview({ products }: { products: Product[] }) {
  return (
    <div className="table-wrap">
      <table className="data">
        <thead><tr><th>SKU</th><th>Product</th><th className="num">Price to Coastline</th><th className="num">Retail</th><th className="num">MAP</th><th className="num">Qty</th></tr></thead>
        <tbody>
          {products.map((p, i) => (
            <tr key={`${p.sku}-${i}`}>
              <td>{p.sku}</td><td>{p.title}</td><td className="num">{usd(p.cost)}</td><td className="num">{usd(p.price)}</td><td className="num">{usd(p.map)}</td>
              <td className="num">{p.qty ?? <span className="stalled">?</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** A loaded file starts unchecked; markChecked runs after the progress animation. */
export function useFile() {
  const [state, setState] = useState<{ file: ParsedFile; name: string; checked: boolean; problem: string | null } | null>(null)
  return [
    state,
    (text: string, name: string) => { const file = readFile(text); setState({ file, name, checked: false, problem: fileProblem(name, text, file) }) },
    () => setState(null),
    () => setState((s) => s && { ...s, checked: true }),
  ] as const
}
