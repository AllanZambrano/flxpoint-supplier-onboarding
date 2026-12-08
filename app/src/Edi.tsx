import { useEffect, useRef, useState } from 'react'
import { Upload } from './Engine'
import { CLEANUPS, cleanFile, droppedData, fix846, handled, pad15, read846, test850, type Edi846, type EdiIssue } from './lib/edi'
import type { Flow } from './Supplier'
import { useHandoff } from './Handoff'
import { askHelp } from './AskHelp'
import { BusyButton, Check, download, Progress, SecurityNote, Spinner, Tip } from './ui'

/** EDI text that wraps only between elements (after each *), never inside a value. <wbr> keeps copy-paste exact. */
const segments = (text: string) => text.split('*').flatMap((part, i, all) => (i < all.length - 1 ? [part, '*', <wbr key={i} />] : [part]))

type El = [value: string, label: string, yours?: boolean]
/** The ISA/GS header as labelled columns, one box per element, with the raw text to copy underneath. */
function Envelope({ qual, id, version }: { qual: string; id: string; version: string }) {
  const you = id || 'YOURID'
  const rows: { name: string; what: string; els: El[] }[] = [
    { name: 'ISA', what: 'The envelope: who it’s from, who it’s to, test or live', els: [
      ['00', 'No password'], ['', 'Blank'], ['00', 'No security'], ['', 'Blank'],
      [qual, 'Your ID type', true], [you, 'You (15 characters)', true], ['ZZ', 'Their ID type'], ['FLXPOINT', 'Flxpoint (15 characters)'],
      ['YYMMDD', 'Date'], ['HHMM', 'Time'], ['U', 'Standard'], ['00401', 'Version'], ['000000001', 'File number, +1 each file'],
      ['0', 'No receipt'], ['T', 'T test, P live'], ['>', 'Sub-separator'],
    ] },
    { name: 'GS', what: 'The group: what kind of document is inside', els: [
      ['IB', 'Inventory (846)'], [you, 'You', true], ['FLXPOINT', 'Flxpoint'], ['CCYYMMDD', 'Date'], ['HHMM', 'Time'],
      ['1', 'Group number'], ['X', 'X12 standard'], [version, 'Version', true],
    ] },
  ]
  const raw = `ISA*00*          *00*          *${qual}*${pad15(you)}*ZZ*FLXPOINT       *YYMMDD*HHMM*U*00401*000000001*0*T*>~\nGS*IB*${you}*FLXPOINT*CCYYMMDD*HHMM*1*X*${version}~`
  return (
    <div className="envelope">
      {rows.map((r) => (
        <div key={r.name} className="env-row">
          <p className="small-text"><b>{r.name}</b> <span className="muted">{r.what}</span></p>
          <ol className="env-els" aria-label={`${r.name} columns`}>
            <li className="env-el seg"><code>{r.name}</code><span>Line type</span></li>
            {r.els.map(([v, label, yours], i) => (
              <li key={i} className={`env-el ${yours ? 'yours' : ''}`}><code>{v || ' '}</code><span>{label}</span></li>
            ))}
          </ol>
        </div>
      ))}
      <details className="small-text">
        <summary>The header as text, to copy</summary>
        <pre className="code small edi">{segments(raw)}</pre>
      </details>
    </div>
  )
}

const DOCS: { code: string; name: string; dir: string; required: boolean }[] = [
  { code: '846', name: 'Inventory advice', dir: 'You send', required: true },
  { code: '850', name: 'Purchase order', dir: 'You receive', required: true },
  { code: '855', name: 'PO acknowledgment', dir: 'You send', required: true },
  { code: '856', name: 'Ship notice (tracking)', dir: 'You send', required: true },
  { code: '810', name: 'Invoice', dir: 'You send', required: true },
  { code: '997', name: 'Functional acknowledgment', dir: 'Both', required: true },
  { code: '870', name: 'Order status, cancellations', dir: 'You send', required: false },
]

type Reply = { code: string; label: string; state: 'wait' | 'run' | 'ok' | 'bad'; note?: string }

/** In a mix: `withOrders` / `withTracking` are false when orders or tracking go another way (no 850, or no 856, to test),
 *  and `catalogElsewhere` is true when a catalog file or Shopify already carries retail price and MAP. */
export function EdiPath({ flow, onBack, onDone, withOrders = true, withTracking = withOrders, catalogElsewhere = false }: { flow: Flow; onBack: () => void; onDone: (n: number, frequency: string, note?: string) => void; withOrders?: boolean; withTracking?: boolean; catalogElsewhere?: boolean }) {
  const { supplier } = flow
  const domain = supplier.email.split('@')[1]
  const handoff = useHandoff(flow, 'the EDI setup', { name: 'Sam Ortiz', email: `edi@${domain}` })

  // 1. IDs
  const [qual, setQual] = useState('ZZ')
  const [id, setId] = useState('')
  // Summit already sent a sample 846; offer the ID from it instead of making them retype it.
  const knownId = supplier.id === 'summit' ? 'SUMMITNATL' : ''
  const [version, setVersion] = useState('004010VICS')
  const [extra, setExtra] = useState(false)
  const [idsSaved, setIdsSaved] = useState(false)
  const idOk = /^[A-Z0-9]{2,15}$/.test(id)

  // 2. folder
  const [reveal, setReveal] = useState(false)
  const [folderOk, setFolderOk] = useState(false)

  // 3. test 846
  const [file, setFile] = useState<{ name: string; text: string; checked: boolean } | null>(null)
  const result = file ? read846(file.text) : null
  // Rules Coastline switched on for this supplier run first; what they handle isn't an error.
  const rules = file && supplier.cleanups?.length ? cleanFile(file.text, supplier.cleanups).applied : []
  const accepted = CLEANUPS.filter((c) => rules.some((a) => a.id === c.id))
  const issues: EdiIssue[] = result ? [
    ...(result.version && result.version !== version ? [{ line: 2, code: 'ENV-GS08', level: 'warn' as const, title: `GS08 says ${result.version}, but you picked ${version} above.`, fix: `Use the same version in both. Flxpoint prefers 004010VICS; change GS08, or change the version above.` }] : []),
    ...(result.sender && result.sender !== id ? [{ line: 1, code: 'ENV-ISA06', level: 'error' as const, title: `The file says it’s from “${result.sender}”, but you told us your ID is ${id}.`, fix: `Set ISA06 and GS02 to ${id}, or change the ID above if that’s the one you use.` }] : []),
    ...result.issues.filter((i) => !handled(i, rules)),
  ] : []
  const clean = !!result && result.items.length > 0 && issues.length === 0

  // 4. retail price and MAP: an 846 doesn't carry them
  const needsPricing = !catalogElsewhere && (supplier.req.fields.includes('price') || supplier.req.fields.includes('map'))
  const [pricing, setPricing] = useState<'' | 'catalog' | 'coastline'>('')

  // 5. test exchange
  const [replies, setReplies] = useState<Reply[] | null>(null)
  const exchangeDone = !withOrders || (!!replies && replies.every((r) => r.state === 'ok'))

  // 6. go live
  const [liveOk, setLiveOk] = useState(false)
  const ready = clean && (!needsPricing || pricing) && exchangeDone && liveOk

  return (
    <section className="stack">
      <h1>Connect by EDI</h1>
      <p className="lede">Your EDI team trades standard X12 documents with Flxpoint over SFTP. We check every file the moment it lands, so problems show up here, not weeks later.</p>

      <div className="edi-track" aria-label="EDI setup progress">
        {([['IDs and folder', folderOk], ['Test 846', clean], ...(withOrders ? [['Test order', exchangeDone]] : []), ['Go live', liveOk]] as [string, boolean][]).map(([label, done], i) => (
          <span key={label} className={done ? 'done' : ''}>{done ? <Check size={11} /> : i + 1} {label}</span>
        ))}
      </div>

      <div className="card stack">
        <div className="panel-title">
          <h2>1. Your EDI IDs and folder</h2>
          {handoff.button}
        </div>
        {handoff.notice}
        {!handoff.waiting && (
          <>
            <div className="grid3 edi-ids">
              <label className="field">Interchange ID <Tip text="ISA06 and GS02 on every file you send. Up to 15 letters or numbers; we pad it with spaces." />
                <input value={id} maxLength={15} onChange={(e) => { setId(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setIdsSaved(false) }} placeholder="e.g. SUMMITNATL" disabled={idsSaved} />
                {knownId && !id && !idsSaved && <button type="button" className="btn quiet small" style={{ justifySelf: 'start', paddingLeft: 0 }} onClick={() => setId(knownId)}>Use {knownId}, from the 846 you sent Nov 28</button>}
              </label>
              <label className="field">Qualifier <Tip text="ISA05. ZZ (mutually defined) is what most suppliers use with Flxpoint." />
                <select value={qual} onChange={(e) => setQual(e.target.value)} disabled={idsSaved}><option>ZZ</option><option value="01">01 (DUNS)</option><option value="12">12 (phone)</option></select>
              </label>
              <label className="field">Version <Tip text="GS08. 004010VICS is preferred; 004010 works with a warning." />
                <select value={version} onChange={(e) => setVersion(e.target.value)} disabled={idsSaved}><option>004010VICS</option><option>004010</option></select>
              </label>
            </div>
            <Envelope qual={qual} id={id} version={version} />
            <div>
              <p style={{ fontWeight: 600, marginBottom: 8 }}>Documents you’ll trade</p>
              <div className="row">
                {DOCS.map((d) => d.required
                  ? <span key={d.code} className="chip locked" title={`${d.name} · ${d.dir}`}><b>{d.code}</b> {d.name}</span>
                  : <button key={d.code} className="chip" aria-pressed={extra} onClick={() => setExtra(!extra)} disabled={idsSaved}><b>{d.code}</b> {d.name} (optional)</button>)}
              </div>
            </div>
            {!idsSaved ? (
              <div className="row">
                <BusyButton className="btn" busyText="Saving your IDs…" ms={800} disabled={!idOk} onClick={() => { setIdsSaved(true); handoff.handBack() }}>Save IDs</BusyButton>
                {id && !idOk && <span className="err-line">Use 2 to 15 letters or numbers.</span>}
              </div>
            ) : (
              <p className="ok-line"><Check size={14} /> Saved. Every file you send must start with {qual} {id}. <button className="btn quiet small" onClick={() => setIdsSaved(false)}>Change</button></p>
            )}
          </>
        )}
      {idsSaved && (
        <>
          <div className="panel-title" style={{ borderTop: '1px solid var(--line-soft)', paddingTop: 14 }}><h3>Your EDI folder</h3>{folderOk && <span className="pill ok">Ready</span>}</div>
          <p className="small-text">Flxpoint gives every EDI supplier an SFTP account with two folders. No AS2 and no VAN.</p>
          <table className="data" style={{ fontSize: 14 }}>
            <tbody>
              <tr><td className="muted" style={{ width: 140 }}>Server</td><td>sftp.flxpoint.com, port 22</td></tr>
              <tr><td className="muted">Username</td><td>edi-{supplier.id}</td></tr>
              <tr><td className="muted">Password</td><td>{reveal ? 'Qx8#vL2m-Ed4rT' : '••••••••••••••'} <button className="btn quiet small" onClick={() => setReveal(!reveal)}>{reveal ? 'Hide' : 'Show'}</button></td></tr>
              <tr><td className="muted"><code>/in</code></td><td>You drop 846, 855, 856, 810 and 997 files here</td></tr>
              <tr><td className="muted"><code>/out</code></td><td>We drop 850 orders and 997 acknowledgments here. Read them, don’t delete them; move them to <code>/out/archive</code>.</td></tr>
            </tbody>
          </table>
          <p className="small-text muted">Give every file a new name; a file with a name we’ve already read is skipped.</p>
          <SecurityNote>Only people signed in to {supplier.name}’s setup see this password, and it’s never emailed. Your EDI translator can use an SSH key instead.</SecurityNote>
          {!folderOk && <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setFolderOk(true)}>We’re connected</button>}
        </>
      )}
      </div>

      {folderOk && (
        <div className="card stack">
          <div className="panel-title"><h2>2. Send a test 846</h2>{clean && <span className="pill ok">Passed</span>}</div>
          {!file && (
            <>
              <p className="small-text">Drop a test inventory file in <code>/in</code>, or upload it here. Mark it as a test (ISA15 = T).</p>
              <Upload hint="An .edi or .txt file with one 846 in it." onFile={(text, name) => setFile({ text, name, checked: false })} samples={[{ label: 'Use Summit’s sample 846', file: 'summit-national_edi-846-sample.edi' }]} />
            </>
          )}
          {file && !file.checked && (
            <Progress onDone={() => setFile({ ...file, checked: true })} lines={[`Reading ${file.name}`, 'Checking the envelope and your IDs', 'Reading items, cost and quantity', 'Running Flxpoint’s 846 rules']} />
          )}
          {file?.checked && result && (
            <>
              <dl className="facts edi-facts">
                <div><dt>From</dt><dd className={result.sender === id ? '' : 'bad'}>{result.sender || '—'}</dd></div>
                <div><dt>To</dt><dd className={result.receiver === 'FLXPOINT' ? '' : 'bad'}>{result.receiver || '—'}</dd></div>
                <div><dt>Mode</dt><dd className={result.testMode || accepted.some((c) => c.id === 'testflag') ? '' : 'bad'}>{result.testMode ? 'Test' : accepted.some((c) => c.id === 'testflag') ? 'Treated as test' : 'Production'}</dd></div>
                <div><dt>Items</dt><dd>{result.items.length}</dd></div>
              </dl>
              {accepted.length > 0 && <p className="muted small-text">Coastline accepts {accepted.length} of these as is: {accepted.map((c) => (c.drops ? droppedData(rules.filter((a) => a.id === c.id).map((a) => a.seg)) + ' lines' : c.short)).join(', ').replace('restock dates lines', 'restock date lines')}.</p>}
              {issues.length > 0 ? (
                <>
                  <p className="err-line" role="alert">{issues.filter((i) => i.level === 'error').length} thing{issues.filter((i) => i.level === 'error').length === 1 ? '' : 's'} would get this file rejected, plus {issues.filter((i) => i.level === 'warn').length} to fix before going live. Hover a highlighted line to see why.</p>
                  <ul className="issues">
                    {issues.map((i, k) => (
                      <li key={k} className={i.level}>
                        <div className="issue-head"><span className={`pill ${i.level === 'error' ? 'warn' : ''}`}>{i.level === 'error' ? 'Gets the file rejected' : 'Fix before going live'}</span><code>{i.code}</code><span className="muted small-text">line {i.line}</span></div>
                        <b>{i.title}</b>
                        <p className="small-text">{i.fix}</p>
                        <button type="button" className="link small-text" onClick={() => askHelp(`Our test 846, line ${i.line}, ${i.code}: ${i.title} What does this mean, and how do we fix it?`)}>Ask about this</button>
                      </li>
                    ))}
                  </ul>
                  <RawEdi lines={result.lines} issues={issues} />
                  <div className="row">
                    <BusyButton className="btn" busyText="Reading the new file in /in…" ms={1100} onClick={() => setFile({ name: file.name.replace(/(\.\w+)?$/, '_fixed$1'), text: fix846(file.text, id, version), checked: false })}>Send the corrected file (demo)</BusyButton>
                    <button className="btn quiet small" onClick={() => setFile(null)}>Upload a different file</button>
                  </div>
                </>
              ) : (
                <>
                  <p className="ok-line"><Check size={14} /> {file.name} passed every check. Flxpoint would read {result.items.length} items, and a 997 accepting it is in /out.</p>
                  <div className="table-wrap">
                    <table className="data">
                      <thead><tr><th>SKU</th><th>UPC</th><th>Product</th><th className="num">Your price to us</th><th className="num">Units</th></tr></thead>
                      <tbody>{result.items.map((it) => <tr key={it.sku}><td>{it.sku}</td><td>{it.upc}</td><td>{it.title}</td><td className="num">{it.cost?.toFixed(2)}</td><td className="num">{it.qty}</td></tr>)}</tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {clean && needsPricing && (
        <div className="card stack">
          <div className="panel-title"><h2>Retail price and MAP</h2>{pricing && <span className="pill ok">Done</span>}</div>
          <p className="small-text">An 846 carries cost and stock, not retail price or MAP. Coastline needs those once, and again only when they change.</p>
          <div className="choices two">
            <button className="choice" aria-pressed={pricing === 'catalog'} onClick={() => setPricing('catalog')}><b>We’ll send a catalog file</b><span>A small CSV in /in/catalog: SKU, retail price, MAP.</span></button>
            <button className="choice" aria-pressed={pricing === 'coastline'} onClick={() => setPricing('coastline')}><b>Coastline sets retail; we have no MAP</b><span>Nothing more to send.</span></button>
          </div>
          {pricing === 'catalog' && (
            <p className="small-text muted">
              <button className="btn quiet small" onClick={() => download('coastline-catalog-template.csv', `SKU,Retail price,MAP\n${result!.items.map((i) => `${i.sku},,`).join('\n')}\n`)}>Download the catalog template</button> It’s pre-filled with your {result!.items.length} SKUs.
            </p>
          )}
        </div>
      )}

      {withOrders && clean && (!needsPricing || pricing) && (
        <TestExchange withTracking={withTracking} id={id} first={result!.items[0]} replies={replies} setReplies={setReplies} />
      )}

      {clean && (!needsPricing || pricing) && exchangeDone && (
        <div className={`issue ${liveOk ? 'resolved' : 'check'}`}>
          <div className="row" style={{ justifyContent: 'space-between' }}><h3>{withOrders ? '4. Go live together' : '3. Go live together'}</h3>{liveOk && <span className="pill ok">Confirmed</span>}</div>
          <p>When Coastline approves, both sides switch ISA15 from T to P on the same day. Clear any test files out of /in first{withOrders ? ', then watch the first real order go 850 → 855 → 856 → 810' : ''}. Send an 846 at least {supplier.req.frequency.toLowerCase()}, as Coastline asked; hourly is best.{!withOrders && ' Orders and tracking go the way you chose in your mix, not by EDI.'}</p>
          {!liveOk && <button className="btn small" onClick={() => setLiveOk(true)}>Got it</button>}
        </div>
      )}

      <div className="footer-bar">
        <button className="btn quiet" onClick={onBack}>Back</button>
        <button className="btn" disabled={!ready} onClick={() => onDone(result!.items.length, 'Every hour', pricing === 'catalog' ? 'Retail price and MAP still to come in your catalog file (/in/catalog)' : undefined)}>Continue</button>
      </div>
      {handoff.modal}
    </section>
  )
}

function RawEdi({ lines, issues }: { lines: string[]; issues: EdiIssue[] }) {
  const bad = new Map(issues.map((i) => [i.line, i]))
  return (
    <pre className="raw edi-raw">{lines.map((l, i) => {
      const issue = bad.get(i + 1)
      return (
        <span key={i} className={`raw-line ${issue?.level ?? ''}`} tabIndex={issue ? 0 : undefined}>
          <i>{i + 1}</i>{l}~
          {issue && <span role="tooltip" className="tip wide">{issue.title} {issue.fix}</span>}
        </span>
      )
    })}</pre>
  )
}

/** Flxpoint drops a test 850 in /out; the supplier answers with 997, 855, 856 and 810. The 855 fails once on purpose to show a fix. */
function TestExchange({ id, first, replies, setReplies, withTracking }: { withTracking: boolean; id: string; first: Edi846['items'][number]; replies: Reply[] | null; setReplies: (r: Reply[]) => void }) {
  const [show850, setShow850] = useState(false)
  const [running, setRunning] = useState(false)
  const fixed855 = useRef(false)
  const total = (first.cost ?? 0).toFixed(2)

  const plan = (): Reply[] => [
    { code: '997', label: 'Acknowledged the test order', state: 'wait' },
    { code: '855', label: 'Confirmed the order', state: 'wait' },
    { code: '856', label: 'Sent the ship notice with tracking', state: 'wait' },
    { code: '810', label: 'Sent the invoice', state: 'wait' },
  ].filter((r) => withTracking || r.code !== '856') as Reply[]
  const outcome = (r: Reply): Reply => {
    if (r.code === '997') return { ...r, state: 'ok', note: `997_${id}_850.edi accepted the 850` }
    if (r.code === '855' && !fixed855.current) return { ...r, state: 'bad', note: 'BAK03 says “CLTEST850001”, but the order number is “CL-TEST-850-001”. Echo the PO number from BEG03 exactly, dashes included.' }
    if (r.code === '855') return { ...r, state: 'ok', note: 'Accepted 1 of 1 lines' }
    if (r.code === '856') return { ...r, state: 'ok', note: 'UPS 1Z999AA10123456784, shipped today' }
    return { ...r, state: 'ok', note: `Invoice INV-TEST-001 for $${total} matches the order` }
  }

  // Check the replies one by one, like the hourly job reading /in.
  useEffect(() => {
    if (!running || !replies) return
    const i = replies.findIndex((r) => r.state === 'wait' || r.state === 'run')
    if (i < 0) { setRunning(false); return }
    if (replies[i].state === 'wait') { setReplies(replies.map((r, k) => (k === i ? { ...r, state: 'run' } : r))); return }
    const t = setTimeout(() => {
      const next = replies.map((r, k) => (k === i ? outcome(r) : r))
      setReplies(next)
      if (next[i].state === 'bad') setRunning(false)
    }, 900)
    return () => clearTimeout(t)
  }, [running, replies]) // eslint-disable-line react-hooks/exhaustive-deps

  const failed = replies?.find((r) => r.state === 'bad')
  const done = !!replies && replies.every((r) => r.state === 'ok')

  return (
    <div className="card stack">
      <div className="panel-title"><h2>3. Answer a test order</h2>{done && <span className="pill ok">All {replies!.length} passed</span>}</div>
      <p className="small-text">We put test order <b>CL-TEST-850-001</b> in <code>/out</code>, marked as a test. Answer it the way you would a real one{withTracking ? '' : ' (tracking comes back the way you chose in your mix, so no 856 here)'}, then we read your replies from <code>/in</code>. Nothing ships and nothing is charged.</p>
      <button className="btn quiet small" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => setShow850(!show850)}>{show850 ? 'Hide' : 'Show'} the test 850</button>
      {show850 && <pre className="code small edi">{segments(test850(id, first.sku, first.upc, first.cost ?? 0))}</pre>}

      {replies && (
        <ul className="exchange">
          {replies.map((r) => (
            <li key={r.code} className={r.state}>
              <span className="ex-icon" aria-hidden="true">{r.state === 'ok' ? <Check size={12} /> : r.state === 'run' ? <Spinner /> : r.state === 'bad' ? '!' : ''}</span>
              <div><b>{r.code}</b> {r.label}{r.note && <span className="small-text">{r.note}</span>}</div>
            </li>
          ))}
        </ul>
      )}

      {!done && (
        <div className="row">
          {!replies && <button className="btn" onClick={() => { setReplies(plan()); setRunning(true) }}>Check /in for our replies</button>}
          {failed && !running && (
            <BusyButton className="btn" busyText="Reading the new 855…" ms={700} onClick={() => { fixed855.current = true; setReplies(replies!.map((r) => (r.code === failed.code ? { ...r, state: 'wait', note: undefined } : r))); setRunning(true) }}>Send the corrected {failed.code} (demo)</BusyButton>
          )}
          {running && <span className="muted small-text">Reading /in…</span>}
        </div>
      )}
      <p className="small-text muted">Tip: check each file in Flxpector, Flxpoint’s free EDI validator, before you drop it in /in.</p>
    </div>
  )
}

