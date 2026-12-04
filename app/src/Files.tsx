import { useState } from 'react'
import { FileProblem, MapAndFix, NeedsTable, Upload, loadSample, useFile } from './Engine'
import type { FieldKey } from './lib/feed'
import type { Flow } from './Supplier'
import { useHandoff } from './Handoff'
import { BusyButton, Check, Progress, SecurityNote } from './ui'

const BLOCKING: FieldKey[] = ['sku', 'title', 'cost', 'price', 'qty']

type Server = { host: string; port: string; user: string; pass: string; folder: string }

/** Plain-English answer for a failed connection test (mocked server). */
function testConnection(s: Server): { ok: true } | { ok: false; why: string } {
  if (!s.host.includes('.')) return { ok: false, why: `We couldn't find a server called "${s.host || '(empty)'}". Check the address with whoever runs your server.` }
  if (s.port === '21') return { ok: false, why: `We reached ${s.host}, but port 21 is plain FTP, which sends passwords unencrypted. Turn on SFTP for this account. It usually uses port 22.` }
  if (s.pass.length < 8) return { ok: false, why: `${s.host} turned down the username or password. Check both and try again.` }
  return { ok: true }
}

const FREQUENCIES = ['Every hour', 'Every 4 hours', 'Once a day']

/** `stockBy` names the other connection carrying price and quantity in a mix; then the file is the catalog only, read nightly. */
export function FilesPath({ flow, onBack, onDone, stockBy }: { flow: Flow; onBack: () => void; onDone: (n: number, frequency: string) => void; stockBy?: string }) {
  const { supplier } = flow
  const [where, setWhere] = useState<'hosted' | 'own' | null>(null)
  const [server, setServer] = useState<Server>({ host: 'ftp.ridgeline-example.com', port: '21', user: 'coastline_feed', pass: 'Rl-9fQ2!vx77', folder: '/outbound' })
  const [result, setResult] = useState<ReturnType<typeof testConnection> | null>(null)
  const handoff = useHandoff(flow, 'the server setup', { name: 'Priya Shah', email: 'priya@ridgeline-example.com' })
  const [ready, setReady] = useState<number | null>(null)
  const [frequency, setFrequency] = useState('')
  const tooSlow = FREQUENCIES.indexOf(frequency) > FREQUENCIES.indexOf(supplier.req.frequency)
  const [reveal, setReveal] = useState(false)
  const [loaded, setFile, clear, markChecked] = useFile()
  const connected = where === 'hosted' || result?.ok
  const required = supplier.req.fields.filter((k) => BLOCKING.includes(k))

  return (
    <section className="stack">
      <h1>Send us your product file</h1>
      <p className="lede">You'll put a file in a folder on a schedule, and we'll read it from there. Set it up once.</p>

      <div className="card stack">
        <div className="panel-title"><h2>What Coastline needs in the file</h2></div>
        <NeedsTable fields={supplier.req.fields} />
      </div>

      <div className="card stack">
        <div className="panel-title">
          <h2>Where will the file live?</h2>
          {handoff.button}
        </div>
        {handoff.notice}
        {!handoff.waiting && (
          <>
            <div className="choices two">
              <button className="choice" aria-pressed={where === 'hosted'} onClick={() => { setWhere('hosted'); handoff.handBack() }}>
                <b>Use a folder we host for you</b><span>Easiest. Nothing to set up on your side.</span>
              </button>
              <button className="choice" aria-pressed={where === 'own'} onClick={() => setWhere('own')}>
                <b>Use our own server</b><span>You already send files from an SFTP server.</span>
              </button>
            </div>

            {where === 'hosted' && (
              <div className="stack">
                <table className="data" style={{ fontSize: 14 }}>
                  <tbody>
                    <tr><td className="muted" style={{ width: 140 }}>Server</td><td>sftp.flxpoint.com, port 22</td></tr>
                    <tr><td className="muted">Username</td><td>coastline-{supplier.id}</td></tr>
                    <tr><td className="muted">Password</td><td>{reveal ? 'tR7#mq4Lz-29wd' : '••••••••••••••'} <button className="btn quiet small" onClick={() => setReveal(!reveal)}>{reveal ? 'Hide' : 'Show'}</button></td></tr>
                    <tr><td className="muted">Put files in</td><td>/inventory</td></tr>
                  </tbody>
                </table>
                <SecurityNote>Only people signed in to {supplier.name}’s setup can see this password, and we never email it. In the real product, sign-in and an audit log would protect this page.</SecurityNote>
              </div>
            )}

            {where === 'own' && (
              <div className="stack">
                <div className="grid3">
                  <label className="field">Server address<input value={server.host} onChange={(e) => setServer({ ...server, host: e.target.value })} /></label>
                  <label className="field">Port<input value={server.port} onChange={(e) => setServer({ ...server, port: e.target.value })} /></label>
                  <label className="field">Folder<input value={server.folder} onChange={(e) => setServer({ ...server, folder: e.target.value })} /></label>
                </div>
                <div className="grid2">
                  <label className="field">Username<input value={server.user} onChange={(e) => setServer({ ...server, user: e.target.value })} /></label>
                  <label className="field">Password<input type="password" value={server.pass} onChange={(e) => setServer({ ...server, pass: e.target.value })} /></label>
                </div>
                <div className="row">
                  <BusyButton className="btn" busyText={`Connecting to ${server.host || 'server'}…`} ms={1300} onClick={() => { const r = testConnection(server); setResult(r); if (r.ok) handoff.handBack() }}>Test connection</BusyButton>
                  {result?.ok && <span className="ok-line"><Check size={14} /> Connected. We found inventory_20261128.csv in {server.folder}.</span>}
                </div>
                {result && !result.ok && <p className="err-line" role="alert">{result.why}</p>}
                <SecurityNote>The password is encrypted and stored with this connection, never sent by email. In the real product, an SSH key would be the better option.</SecurityNote>
              </div>
            )}
          </>
        )}
      </div>

      {connected && !handoff.waiting && !loaded && (
        <div className="card stack">
          <div className="panel-title"><h2>{where === 'own' ? 'Read your file' : 'Upload a first file'}</h2></div>
          {where === 'own' ? (
            <div className="row">
              <BusyButton className="btn" busyText="Downloading from your server…" ms={900} onClick={() => loadSample('ridgeline-distribution_inventory-feed_ftp.csv').then((t) => setFile(t, 'inventory_20261128.csv'))}>Read inventory_20261128.csv</BusyButton>
              <span className="muted small-text">We'll check it now, before anything goes live.</span>
            </div>
          ) : (
            <Upload onFile={setFile} samples={[{ label: supplier.id === 'ridgeline' ? 'Use a sample file (Ridgeline feed)' : 'Use a sample file (demo)', file: 'ridgeline-distribution_inventory-feed_ftp.csv' }]} />
          )}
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

      {loaded?.checked && (
        <>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn quiet small" onClick={clear}>Use a different file</button></div>
          <MapAndFix key={loaded.name} file={loaded.file} fileName={loaded.name} required={required} onReady={(p) => setReady(p.length)} confirmed={ready !== null} />
        </>
      )}

      {ready !== null && stockBy && (
        <div className="card stack">
          <div className="panel-title"><h2>When we read your file</h2><span className="pill">Once a night</span></div>
          <p className="muted">This file is your catalog: names, SKUs, UPCs and prices. Stock and price changes come by {stockBy}, so drop a new file only when products change. We read the newest one every night.</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => onDone(ready, 'Once a day')}>Continue</button>
          </div>
        </div>
      )}

      {ready !== null && !stockBy && (
        <div className="card stack">
          <div className="panel-title"><h2>How often will you update the file?</h2></div>
          <p className="muted">Coastline asks for stock and prices {supplier.req.frequency.toLowerCase()}, so shoppers don't buy things you've run out of. We read the newest file in the folder each time.</p>
          <div className="row">
            {FREQUENCIES.map((f) => <button key={f} className="chip" aria-pressed={frequency === f} onClick={() => setFrequency(f)}>{f}</button>)}
          </div>
          {frequency && (tooSlow
            ? <p className="err-line" role="alert">{frequency} is less often than Coastline needs. Between files, stock can run out and orders would fail. Pick {supplier.req.frequency.toLowerCase()} or more often.</p>
            : <p className="ok-line"><Check size={14} /> We'll read your file {frequency.toLowerCase()}, starting today.</p>)}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" disabled={!frequency || tooSlow} onClick={() => onDone(ready, frequency)}>Continue</button>
          </div>
        </div>
      )}

      <div className="footer-bar"><button className="btn quiet" onClick={onBack}>Back</button><span /></div>

      {handoff.modal}
    </section>
  )
}
