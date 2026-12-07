import { useRef, useState } from 'react'
import { DEMO_SHEET, DEMO_SHEET_FILE, parseSheetLink } from './lib/sheet'
import { FileProblem, loadSample, MapAndFix, NeedsTable, Upload, useFile } from './Engine'
import type { FieldKey } from './lib/feed'
import type { Flow } from './Supplier'
import { useHandoff } from './Handoff'
import { BusyButton, Check, Progress, SecurityNote, Spinner } from './ui'

const BLOCKING: FieldKey[] = ['sku', 'title', 'cost', 'price', 'qty']

type Server = { host: string; port: string; user: string; pass: string; folder: string }

/** Plain-English answer for a failed connection test (mocked server). */
/** The demo server's real details, so a wrong host, port or password fails the way a real one would. */
const demoServer = (domain: string): Server => ({ host: `sftp.${domain}`, port: '22', user: 'coastline_feed', pass: 'Rl-9fQ2!vx77', folder: '/exports/coastline' })

export function testConnection(s: Server, domain: string): { ok: true } | { ok: false; why: string } {
  const real = demoServer(domain)
  if (!s.host.includes('.')) return { ok: false, why: `We couldn't find a server called "${s.host || '(empty)'}". Check the address with whoever runs your server.` }
  if (s.host.trim().toLowerCase() !== real.host) return { ok: false, why: `We couldn't reach ${s.host}. Check the spelling, and that the server allows Flxpoint's IP addresses (listed below).` }
  if (s.port === '21') return { ok: false, why: `We reached ${s.host}, but port 21 is plain FTP, which sends passwords unencrypted. Turn on SFTP for this account. It usually uses port 22.` }
  if (s.port.trim() !== real.port) return { ok: false, why: `Nothing answered on port ${s.port || '(empty)'} at ${s.host}. SFTP usually uses port 22; check which port your server listens on.` }
  if (s.user.trim() !== real.user || s.pass !== real.pass) return { ok: false, why: `${s.host} turned down the username or password. Check both and try again.` }
  if (!s.folder.trim()) return { ok: false, why: 'Connected, but which folder should we read? Add the folder your file lands in, for example /exports/coastline.' }
  return { ok: true }
}

const FREQUENCIES = ['Every hour', 'Every 4 hours', 'Once a day']

/** `stockBy` names the other connection carrying price and quantity in a mix; then the file is the catalog only, read nightly. */
export function FilesPath({ flow, onBack, onDone, stockBy }: { flow: Flow; onBack: () => void; onDone: (n: number, frequency: string, where?: string) => void; stockBy?: string }) {
  const { supplier } = flow
  // A Google Sheet first: we read the products from it now and keep reading it, so there's no file to send. Upload + folder is for systems that export files.
  const [source, setSource] = useState<'sheet' | 'file'>('sheet')
  const [where, setWhere] = useState<'hosted' | 'own'>('hosted')
  const [sheet, setSheet] = useState('')
  const [sheetBusy, setSheetBusy] = useState(false)
  const [sheetErr, setSheetErr] = useState('')
  const domain = supplier.email.split('@')[1]
  const [server, setServer] = useState<Server>({ host: '', port: '22', user: '', pass: '', folder: '' })
  const [result, setResult] = useState<ReturnType<typeof testConnection> | null>(null)
  const handoff = useHandoff(flow, 'the server setup', { name: 'Priya Shah', email: 'priya@ridgeline-example.com' })
  const [ready, setReady] = useState<number | null>(null)
  const stockCard = useRef<HTMLDivElement>(null)
  const [frequency, setFrequency] = useState('')
  const tooSlow = FREQUENCIES.indexOf(frequency) > FREQUENCIES.indexOf(supplier.req.frequency)
  const [reveal, setReveal] = useState(false)
  const [loaded, setFile, clear, markChecked] = useFile()
  const whereText = source === 'sheet' ? 'Your Google Sheet' : where === 'own' ? `Your server, ${server.host}/${server.folder.replace(/^\/+/, '')}` : 'A folder Coastline hosts for you'
  const readEvery = supplier.req.frequency.toLowerCase()
  const required = supplier.req.fields.filter((k) => BLOCKING.includes(k))
  const readSheet = async () => {
    setSheetErr('')
    if (!parseSheetLink(sheet)) return setSheetErr('That isn’t a Google Sheets link. Open the sheet, copy the address from the top of the browser (it starts with https://docs.google.com/spreadsheets/), and paste it here.')
    setSheetBusy(true)
    try {
      // The demo link reads the bundled sample, so the demo works without Google.
      const csv = sheet.trim() === DEMO_SHEET ? await loadSample(DEMO_SHEET_FILE) : await fetch('/api/sheet', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ link: sheet.trim() }), signal: AbortSignal.timeout(15_000) })
        .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'We couldn’t read that sheet. Try again in a minute.'); return j.csv as string })
      setFile(csv, 'Your Google Sheet')
    } catch (e) {
      setSheetErr(e instanceof Error && !/abort|timeout|fetch/i.test(e.message) ? e.message : 'We couldn’t reach your sheet. Try again in a minute.')
    }
    setSheetBusy(false)
  }

  return (
    <section className="stack">
      <h1>{source === 'sheet' ? 'Share your product sheet' : 'Send us your product file'}</h1>
      <p className="lede">{source === 'sheet' ? 'Keep your products in a Google Sheet and share the link. We check it now, then keep reading it, so stock stays up to date without sending files.' : 'Upload the file you have now so we can check it. Then set up a folder your system sends new files to.'}</p>

      <div className="card stack">
        <div className="panel-title"><h2>What Coastline needs in the {source === 'sheet' ? 'sheet' : 'file'}</h2></div>
        <NeedsTable fields={supplier.req.fields} />
      </div>

      {!handoff.asColleague && !loaded && source === 'sheet' && (
        <div className="card stack">
          <div className="panel-title"><h2>Share your Google Sheet</h2></div>
          <ol className="small-text" style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>
            <li>Put your products in a Google Sheet. Have a CSV or Excel file? In Google Sheets: File, then Import.</li>
            <li>Select all, then Format, Number, Plain text, so barcodes don’t get shortened.</li>
            <li>Share, then General access: <b>Anyone with the link</b>, as Viewer.</li>
            <li>Paste the sheet’s link here.</li>
          </ol>
          <label className="field">Your Google Sheet link<input value={sheet} placeholder="https://docs.google.com/spreadsheets/d/…" autoComplete="off" onChange={(e) => { setSheet(e.target.value); setSheetErr('') }} onKeyDown={(e) => { if (e.key === 'Enter' && !sheetBusy) readSheet() }} /></label>
          <div className="row">
            <button className="btn" disabled={sheetBusy || !sheet.trim()} onClick={readSheet}>{sheetBusy ? <><Spinner />Opening your sheet…</> : 'Check the sheet'}</button>
            <button className="btn quiet small" onClick={() => { setSheet(DEMO_SHEET); setSheetErr('') }}>Use a demo sheet link</button>
          </div>
          {sheetErr && <p className="err-line" role="alert">{sheetErr}</p>}
          <p className="small-text muted">We read the sheet the way Flxpoint does, through its CSV export link. Nothing in your sheet changes. <a href="https://help.flxpoint.com/kb/platform-based-sources/csv-xlsx-file-as-a-source" target="_blank" rel="noreferrer">How Flxpoint reads a Google Sheet</a> (new tab).</p>
          <p className="small-text muted">No Google Sheet, or your system exports files on a timer? <button className="link" onClick={() => setSource('file')}>Upload a file instead</button></p>
        </div>
      )}

      {!handoff.asColleague && !loaded && source === 'file' && (
        <div className="card stack">
          <div className="panel-title"><h2>Upload your file</h2></div>
          <p className="muted">The file you have today is fine. We check it now and show anything to fix, before anything goes live.</p>
          <Upload onFile={setFile} samples={[{ label: supplier.id === 'ridgeline' ? 'Use a sample file (Ridgeline feed)' : 'Use a sample file (demo)', file: 'ridgeline-distribution_inventory-feed_ftp.csv' }, { label: 'Use a sample file (old system export)', file: 'tidewater-supply_erp-export.csv' }, { label: 'Use a sample file (some SKUs missing)', file: 'ridgeline-distribution_inventory-feed_missing-skus.csv' }]} />
          <p className="small-text muted">Keep your products in a Google Sheet? <button className="link" onClick={() => setSource('sheet')}>Share the sheet instead</button></p>
        </div>
      )}

      {loaded?.problem && <FileProblem text={loaded.problem} onRetry={clear} />}

      {loaded && !loaded.problem && !loaded.checked && (
        <Progress onDone={markChecked} lines={[
          `Reading ${loaded.name} (${loaded.file.rows.length} rows)`,
          'Matching your columns to Coastline\u2019s',
          'Checking prices, stock and barcodes',
        ]} />
      )}

      {/* Hidden, not removed, while a colleague does the server step: the owner's answers must survive the hand-back. */}
      {loaded?.checked && (
        <div className="stack" hidden={handoff.asColleague}>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn quiet small" onClick={() => { clear(); setReady(null) }}>{source === 'sheet' ? 'Use a different sheet' : 'Use a different file'}</button></div>
          <MapAndFix key={loaded.name} file={loaded.file} fileName={loaded.name} required={required} sheet={source === 'sheet'} rememberAs={supplier.id} onReady={(p) => { setReady(p.length); requestAnimationFrame(() => stockCard.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })) }} confirmed={ready !== null} />
        </div>
      )}

      {(ready !== null || handoff.asColleague) && (
        <div className="card stack" ref={stockCard}>
          <div className="panel-title">
            <h2>{stockBy ? 'Send catalog updates' : 'Keep your stock up to date'}</h2>
            {source === 'file' && handoff.button}
          </div>
          {stockBy
            ? <p className="muted">{source === 'sheet' ? 'Your sheet is your catalog' : 'This file is your catalog'}: names, SKUs, UPCs and prices. Stock and price changes come by {stockBy}, so {source === 'sheet' ? 'change the sheet' : 'drop a new file'} only when products change. We read {source === 'sheet' ? 'it' : 'the newest one'} every night.</p>
            : <div className="why-fresh">
                <p><b>Why this matters:</b> Coastline sells your products on its site. If something sells out and Coastline doesn’t know, shoppers pay for items you don’t have and those orders get cancelled.</p>
                <ol className="flow-strip" aria-label="How updates work">
                  {source === 'sheet'
                    ? <><li>You change a number in your sheet</li><li>Coastline reads it {readEvery}</li><li>Shoppers see the right stock</li></>
                    : <><li>Your system exports the file</li><li>It lands in your folder</li><li>Coastline reads it {readEvery}</li></>}
                </ol>
                <p className="small-text muted">Set it up once and it runs on its own. We email you only if {source === 'sheet' ? 'we can’t read your sheet' : 'a file is late or has a problem'}.</p>
              </div>}
          {handoff.notice}
          {!handoff.waiting && (
            <>
            {source === 'sheet' && (
              <div className="notice" role="note">
                <h3>Keep your stock in this Google Sheet, and keep it current</h3>
                <p>This sheet is what Coastline sells from. When stock changes, change the number in the sheet; we read it {stockBy ? 'every night' : readEvery}, starting today. There’s nothing to upload again.</p>
              </div>
            )}

            {source === 'file' && where === 'hosted' && (
              <div className="stack">
                <p className="muted">We made a folder for {supplier.name}. Set your system, or whoever exports the file, to drop a new one here.</p>
                <table className="data" style={{ fontSize: 14 }}>
                  <tbody>
                    <tr><td className="muted" style={{ width: 140 }}>Server</td><td>sftp.flxpoint.com, port 22</td></tr>
                    <tr><td className="muted">Username</td><td>coastline-{supplier.id}</td></tr>
                    <tr><td className="muted">Password</td><td>{reveal ? 'tR7#mq4Lz-29wd' : '••••••••••••••'} <button className="btn quiet small" onClick={() => setReveal(!reveal)}>{reveal ? 'Hide' : 'Show'}</button></td></tr>
                    <tr><td className="muted">Put files in</td><td>/inventory</td></tr>
                  </tbody>
                </table>
                <SecurityNote>Only people signed in to {supplier.name}’s setup can see this password, and we never email it. In the real product, sign-in and an audit log would protect this page.</SecurityNote>
                <p className="small-text muted">Already send files from your own SFTP server? <button className="link" onClick={() => setWhere('own')}>Use your server instead</button></p>
              </div>
            )}

            {source === 'file' && where === 'own' && (
              <div className="stack">
                <div className="grid3">
                  <label className="field">Server address<input value={server.host} placeholder={`sftp.${domain}`} autoComplete="off" onChange={(e) => { setServer({ ...server, host: e.target.value }); setResult(null) }} /></label>
                  <label className="field">Port<input value={server.port} inputMode="numeric" autoComplete="off" onChange={(e) => { setServer({ ...server, port: e.target.value }); setResult(null) }} /></label>
                  <label className="field">Folder<input value={server.folder} placeholder="/exports/coastline" autoComplete="off" onChange={(e) => { setServer({ ...server, folder: e.target.value }); setResult(null) }} /></label>
                </div>
                <div className="grid2">
                  <label className="field">Username<input value={server.user} placeholder="coastline_feed" autoComplete="off" onChange={(e) => { setServer({ ...server, user: e.target.value }); setResult(null) }} /></label>
                  <label className="field">Password<input type="password" value={server.pass} autoComplete="new-password" onChange={(e) => { setServer({ ...server, pass: e.target.value }); setResult(null) }} /></label>
                </div>
                <details className="small-text">
                  <summary>What to set up on your server (for IT)</summary>
                  <ul style={{ margin: '8px 0 0', paddingLeft: 20, display: 'grid', gap: 4 }}>
                    <li>SFTP on port 22 (not plain FTP), with a user just for Coastline</li>
                    <li>Allow Flxpoint's IP addresses through your firewall (the real product lists them here)</li>
                    <li>A folder we can read, with a new file name each time, e.g. inventory_20261204.csv</li>
                    <li>Write access to /orders and /tracking next to it, if orders and tracking will go by file</li>
                  </ul>
                </details>
                <div className="row">
                  <BusyButton className="btn" busyText={`Connecting to ${server.host || 'server'}…`} ms={1300} onClick={() => setResult(testConnection(server, domain))}>Test connection</BusyButton>
                  {!result?.ok && <button className="btn quiet small" onClick={() => { setServer(demoServer(domain)); setResult(null) }}>Fill in the demo server details</button>}
                  {result?.ok && <span className="ok-line"><Check size={14} /> Connected. We found inventory_20261128.csv in {server.folder}.</span>}
                </div>
                {result?.ok && handoff.asColleague && (
                  <div className="notice">
                    <h3>That’s your part done</h3>
                    <p>The connection works and we can see the file. Hand it back and {handoff.owner} picks up from here: matching the columns and the business answers are theirs.</p>
                    <button className="btn small" onClick={handoff.handBack}>Hand back to {handoff.owner}</button>
                  </div>
                )}
                {result && !result.ok && <p className="err-line" role="alert">{result.why}</p>}
                <SecurityNote>The password is encrypted and stored with this connection, never sent by email. In the real product, an SSH key would be the better option.</SecurityNote>
                <p className="small-text muted">No server of your own? <button className="link" onClick={() => { setWhere('hosted'); setResult(null); handoff.handBack() }}>Use a folder we host instead</button></p>
              </div>
            )}
            </>
          )}
          {source === 'file' && <p className="small-text muted"><a href="https://help.flxpoint.com/en_US/tools/vendors-guide-to-setting-up-sftp" target="_blank" rel="noreferrer">Flxpoint’s guide to setting up SFTP</a> (opens in a new tab), for whoever sets up the export.</p>}

          {!handoff.asColleague && !handoff.waiting && !stockBy && source === 'file' && (
            <div className="stack">
              <h3>How often will you send a new file?</h3>
              <div className="row">
                {FREQUENCIES.map((f) => <button key={f} className="chip" aria-pressed={frequency === f} onClick={() => setFrequency(f)}>{f}</button>)}
              </div>
              {frequency && (tooSlow
                ? <p className="err-line" role="alert">{frequency} is less often than Coastline needs. Between files, stock can run out and orders would fail. Pick {supplier.req.frequency.toLowerCase()} or more often.</p>
                : <p className="ok-line"><Check size={14} /> We'll read your folder {frequency.toLowerCase()}, starting today.</p>)}
            </div>
          )}
          {!handoff.asColleague && !handoff.waiting && (
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              {source === 'file' && where === 'own' && !result?.ok && <span className="small-text muted">Test the connection to your server first.</span>}
              <button className="btn" disabled={source === 'file' && ((where === 'own' && !result?.ok) || (!stockBy && (!frequency || tooSlow)))} onClick={() => onDone(ready ?? 0, stockBy ? 'Once a day' : source === 'sheet' ? supplier.req.frequency : frequency, whereText)}>Continue</button>
            </div>
          )}
        </div>
      )}

      <div className="footer-bar"><button className="btn quiet" onClick={onBack}>Back</button><span /></div>

      {handoff.modal}
    </section>
  )
}
