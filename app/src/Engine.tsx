import { useEffect, useMemo, useRef, useState } from 'react'
import { columnsToAsk, MONEY_FIELDS, type ColumnMatch } from './lib/columns'
import { buildProducts, FIELDS, fileProblem, findIssues, isResolved, readFile, suggestMapping, templateCsv, type FieldKey, type Mapping, type ParsedFile, type Product } from './lib/feed'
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
export function MapAndFix({ file, fileName, required, onReady, confirmed }: { file: ParsedFile; fileName: string; required: FieldKey[]; onReady: (p: Product[]) => void; confirmed?: boolean }) {
  const [map, setMap] = useState<Mapping>(() => suggestMapping(file.headers))
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const ai = useColumnHelp(file, map, setMap, required)
  const toCheck = MONEY_FIELDS.filter((k) => ai.filled[k] && !ai.checked[k])
  const issues = useMemo(() => findIssues(file, map, required), [file, map, required])
  const products = useMemo(() => buildProducts(file, map, issues, answers), [file, map, issues, answers])
  const open = issues.filter((i) => !isResolved(i, answers))
  const auto = FIELDS.filter((f) => map[f.key]).length
  const shown = FIELDS.filter((f) => required.includes(f.key) || map[f.key])
  const first = file.rows.find((r) => r[map.cost ?? ''] && r[map.qty ?? '']) ?? file.rows[0]

  return (
    <div className="stack">
      <div className="card">
        <div className="panel-title">
          <h2>We matched your columns</h2>
          <span className="muted small-text">{fileName} · {file.rows.length} rows · {auto} of {shown.length} matched automatically{ai.count ? ` · ${ai.count} by Claude` : ''}</span>
        </div>
        <div role="status" aria-live="polite">
          {ai.state === 'busy' && <p className="busy small-text"><Spinner />Claude is checking the {ai.asked} columns we couldn’t match… you can pick them yourself meanwhile.</p>}
          {ai.state === 'off' && <p className="small-text muted">We couldn’t suggest the rest automatically. Pick them below.</p>}
          {ai.state === 'done' && <p className="sr-only">Claude suggested {ai.count} column{ai.count === 1 ? '' : 's'}.</p>}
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
                  {file.headers.map((h) => <option key={h}>{h}</option>)}
                </select>
                <span className="ex">{map[f.key] ? `e.g. ${first?.[map[f.key]!] || '(blank)'}` : ''}</span>
                {sug ? <span className="pill ai">Suggested by Claude</span> : map[f.key] ? <span className="pill ok">Matched</span> : required.includes(f.key) ? <span className="pill warn">Needed</span> : <span className="pill">Optional</span>}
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
        {ai.state === 'done' && <p className="small-text muted" style={{ marginTop: 10 }}>To match the last few columns, we sent Claude the column names and 5 example values each, not the whole file.</p>}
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
            return (
              <div key={i.id} className={`issue ${done ? 'resolved' : i.blocking ? '' : 'check'}`}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <h3>{i.title}</h3>
                  {done ? <span className="pill ok">{picked!.label}</span> : <span className={`pill ${i.blocking ? 'warn' : ''}`}>{i.blocking ? 'Blocks these products' : 'Worth a look'}</span>}
                </div>
                {!done && <p>{i.detail}</p>}
                {!done && i.rows.length > 0 && <div className="skus">Affects {i.rows.slice(0, 8).join(', ')}{i.rows.length > 8 ? ` and ${i.rows.length - 8} more` : ''}</div>}
                <div className="row">
                  {!done && i.options.map((o, n) => (
                    <button key={o.id} className={`btn small ${n ? 'secondary' : ''}`} onClick={() => setAnswers({ ...answers, [i.id]: o.id })}>{o.label}</button>
                  ))}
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
          <b>{open.length ? `Answer ${open.length} more to continue` : toCheck.length ? `Check the ${toCheck.length} price column${toCheck.length === 1 ? '' : 's'} Claude matched` : `${products.length} products ready to go live`}</b>
          <p className="small-text muted">{open.length ? 'Each one takes a click.' : toCheck.length ? 'Tick “Looks right” next to each, or pick a different column.' : 'We’ll read your file on the schedule you pick next.'}</p>
        </div>
        {confirmed ? <span className="pill ok">Confirmed</span> : <button className="btn" disabled={open.length > 0 || toCheck.length > 0 || ai.state === 'busy'} onClick={() => onReady(products)}>Continue</button>}
      </div>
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
