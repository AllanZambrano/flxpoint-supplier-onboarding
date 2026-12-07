import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { templateCsv } from './lib/feed'
import { DEFAULT_REQ, type PathKey } from './lib/data'
import { download } from './ui'
import { Tip } from './ui'

/** Setup guides for every connection method. Coastline's team gets the internal version (Flxpoint job names, flow charts, how the AI is used);
 *  a signed-in supplier gets their own guide, with their method first and none of the internal detail. Facts come from research/flxpoint-docs.md. */

const TOC = [
  ['how', 'How onboarding works'],
  ['jobs', 'The 4 jobs'],
  ['shopify', 'Shopify'],
  ['files', 'Files (SFTP)'],
  ['api', 'API'],
  ['edi', 'EDI'],
  ['mixed', 'Mixed'],
  ['errors', 'Common errors'],
  ['security', 'Security'],
  ['glossary', 'Glossary'],
] as const
const METHODS: PathKey[] = ['shopify', 'files', 'api', 'edi', 'mixed']
const CHIPS: Record<PathKey, [string, string]> = { shopify: ['Shopify', '~10 min'], files: ['Files (SFTP)', '~15 min'], api: ['API', 'Developers'], edi: ['EDI', 'EDI team'], mixed: ['Mixed', 'Per job'] }

const jump = (id: string) => (e: React.MouseEvent) => {
  e.preventDefault()
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  history.replaceState(null, '', `#/resources/${id}`)
}

export function Resources({ focus, guide }: { focus?: string; guide?: { name: string; method?: PathKey } }) {
  const forSupplier = !!guide
  const mine = guide?.method
  const methods = mine ? [mine, ...METHODS.filter((m) => m !== mine)] : METHODS
  const order = ['how', 'jobs', ...methods, 'errors', 'security', 'glossary']
  const toc = order.map((id) => TOC.find(([t]) => t === id)!)
  const label = forSupplier ? 'Setup guide' : 'Resources'
  const [active, setActive] = useState(focus ?? 'how')
  const sections: Record<string, ReactNode> = {
    how: (
        <section id="how">
          <h2>How onboarding works</h2>
          <p>{forSupplier
            ? 'Coastline has already set what it needs: the product fields, how often stock and price update, and how fast orders ship. You pick how you run your shop, connect your products, say how orders reach you and how tracking comes back, then test everything and send it for review. Coastline approves, and you’re live. You can stop at any step and come back; your progress is saved.'
            : 'Coastline invites a supplier and sets what it needs: the product fields, how often stock and price update, and how fast orders ship. The supplier opens their link, picks how they run their shop, connects their products, says how orders reach them and how tracking comes back, then tests everything and sends it for review. Coastline approves, and the jobs switch on.'}</p>
          <ol className="doc-steps">
            <li><b>{forSupplier ? 'Your invite.' : 'Invite.'}</b> Coastline picks the fields, update frequency and shipping window.</li>
            <li><b>Connect products.</b> Shopify app, a file, the API or EDI. Every problem is shown in plain language and fixed on the page.{forSupplier && ' Stuck on a step only your IT or EDI team can do? Hand it to them from that step.'}</li>
            <li><b>Orders and tracking.</b> How orders arrive and how tracking comes back, plus carriers and ship days.</li>
            <li><b>Test and send.</b> One test order runs through all four jobs, then the supplier sends it for review.</li>
            <li><b>Approve.</b> Coastline reviews and switches the supplier live.</li>
          </ol>
          {!forSupplier && <Chart src="overview.html" title="How supplier onboarding works" note="Click a method in the chart to open its own flow." />}
        </section>
    ),
    jobs: (
        <section id="jobs">
          <h2>The 4 jobs</h2>
          <p>{forSupplier ? 'Once you’re live, four things run on their own, whichever way you connect.' : 'Whatever the connection method, a live supplier runs the same four jobs. The supplier sees the plain names; the Flxpoint name is what your ops team sees in Flxpoint.'}</p>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Job</th>{!forSupplier && <th>Flxpoint name</th>}<th>What it moves</th><th>How often</th></tr></thead>
              <tbody>
                <tr><td><b>Catalog import</b></td>{!forSupplier && <td><code>Get Inventory [Primary]</code></td>}<td>All products: SKU, title, UPC, cost, retail price</td><td>Daily</td></tr>
                <tr><td><b>Price and quantity updates</b></td>{!forSupplier && <td><code>Get Inventory [Secondary]</code></td>}<td>Cost and units available</td><td>Every 1 to 4 hours (Coastline asks for {DEFAULT_REQ.frequency.toLowerCase()})</td></tr>
                <tr><td><b>Orders out</b></td>{!forSupplier && <td><code>Send Fulfillment Requests</code></td>}<td>Each order with the shopper's address</td><td>As orders come in, or hourly</td></tr>
                <tr><td><b>Tracking back</b></td>{!forSupplier && <td><code>Get Shipments</code></td>}<td>Carrier and tracking number per order</td><td>Hourly</td></tr>
              </tbody>
            </table>
          </div>
          {!forSupplier && <p className="small-text muted">Optional jobs, not part of this setup: Get Invoices and Get Inventory Images.</p>}
          {!forSupplier && <Chart src="jobs.html" title="What the four jobs move" />}
        </section>
    ),
    shopify: (
        <section id="shopify">
          <h2>Shopify</h2>
          <p className="muted">For suppliers whose products already live in a Shopify store. No files, no developers.</p>
          <h3>Install</h3>
          <ol className="doc-steps">
            <li>In the setup link, choose <b>I sell on Shopify</b> and click <b>Install the app</b>.</li>
            <li>Shopify asks you to approve the Flxpoint app for your store (OAuth). Approve it in the same browser.</li>
            <li>Pick the Shopify <Tip text="Each job reads stock from one Shopify location. If you ship from several warehouses, pick the one that ships Coastline’s orders.">location</Tip> that ships Coastline's orders.</li>
            <li>Tell us your cost: upload your wholesale price list, or give one discount off retail. We match the price list to your products by name, scent and size, even without SKUs.</li>
            <li>Answer the questions we find in your notes (made-to-order items, dropship, MAP).</li>
          </ol>
          <h3>Good to know</h3>
          <ul>
            <li>Products without a SKU in Shopify are skipped. Add SKUs to every variant first.</li>
            <li>Orders arrive in your Shopify admin. Tracking comes back when you mark the order fulfilled.</li>
            <li>Refunds and cancellations you make in Shopify don't sync back to Coastline. Tell Coastline directly.</li>
            <li>Reconnecting the app creates a new key and disconnects the old one.</li>
          </ul>
          {!forSupplier && <Chart src="shopify.html" title="The Shopify flow" />}
        </section>
    ),
    files: (
        <section id="files">
          <h2>Files (SFTP)</h2>
          <p className="muted">For suppliers who keep products in a spreadsheet or can export one from their system.</p>
          <h3>Your file</h3>
          <p>CSV or Excel, one row per product, one header row. Column names don't need to match ours; you map them once and we remember. Required: SKU, product name, your price to Coastline, quantity.</p>
          <button className="btn secondary small" onClick={() => download('coastline-product-template.csv', templateCsv(DEFAULT_REQ.fields))}>Download the template</button>
          <h3>Where it goes</h3>
          <div className="grid2">
            <div className="card"><b>A folder we host</b><p className="small-text muted" style={{ marginTop: 6 }}>Nothing to set up. You get a login and drop the file in. Simplest for most suppliers.</p></div>
            <div className="card"><b>Your own SFTP server</b><p className="small-text muted" style={{ marginTop: 6 }}>Give us host, port (usually 22), username, and a password or public key. Never send a private key.</p></div>
          </div>
          <pre className="code">{`/coastline/
  inventory/   ← you drop products and stock here (e.g. inventory_20261204.csv)
  orders/      ← we write Coastline's orders here
  tracking/    ← you drop order ID, carrier, tracking number, ship date`}</pre>
          <h3>Set up your own server (for IT)</h3>
          <ol className="doc-steps">
            <li>Use SFTP, not plain FTP. Any server works (your own, or a hosted one like AWS Transfer Family).</li>
            <li>Make a user just for Coastline, limited to one folder, with a 12+ character password or an SSH key.</li>
            <li>Allow Flxpoint's IP addresses through your firewall on port 22.</li>
            <li>Enter the details in the setup page. We test the connection right there and tell you what's wrong in plain words.</li>
          </ol>
          <p className="small-text muted">Each new file needs a new name, or it's skipped. We read the newest file in the folder. If a SKU appears twice, we ask which row to keep.</p>
          {!forSupplier && <Chart src="files.html" title="The files flow" />}
        </section>
    ),
    api: (
        <section id="api">
          <h2>API</h2>
          <p className="muted">For suppliers with developers. Fastest updates: stock changes land the moment you push them.</p>
          <ol className="doc-steps">
            <li><b>Get a token.</b> The setup page creates a source token scoped to Coastline. It's shown once; store it in your secrets manager.</li>
            <li><b>Push inventory.</b> <code>PUT /inventory/variants</code> with up to 50 variants per call (SKU, cost, quantity).</li>
            <li><b>Poll orders.</b> <code>GET /fulfillment-requests?filterIsAcknowledged=false</code> every few minutes. There are no webhooks.</li>
            <li><b>Acknowledge each order.</b> <code>PATCH /fulfillment-requests/{'{id}'}/acknowledge</code>, or Flxpoint may send it to another supplier.</li>
            <li><b>Send tracking.</b> <code>POST /shipments</code> with tracking number, carrier and the items shipped.</li>
          </ol>
          <pre className="code">{`curl -X PUT https://api.flxpoint.com/inventory/variants \\
  -H "X-API-TOKEN: $FLX_TOKEN" -H "Content-Type: application/json" \\
  -d '[{ "sku": "SN-448812", "cost": 64.50, "quantity": 125 }]'`}</pre>
          <p className="small-text muted">Limit: 2 requests per second per token. Over that you get a 429 with a Retry-After header. 401 means a bad token, 403 a missing scope.</p>
        </section>
    ),
    edi: (
        <section id="edi">
          <h2>EDI</h2>
          <p className="muted">For suppliers with an EDI team. Files travel over SFTP; no AS2 or VAN.</p>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Document</th><th>Direction</th><th>Job</th><th>When</th></tr></thead>
              <tbody>
                <tr><td><b>846</b> Inventory advice</td><td>You → Flxpoint</td><td>Price and quantity</td><td>Hourly, at least daily</td></tr>
                <tr><td><b>850</b> Purchase order</td><td>Flxpoint → you</td><td>Orders out</td><td>Hourly</td></tr>
                <tr><td><b>855</b> PO acknowledgment</td><td>You → Flxpoint</td><td>Orders out</td><td>Within 24 h of the 850</td></tr>
                <tr><td><b>856</b> Ship notice</td><td>You → Flxpoint</td><td>Tracking back</td><td>Hourly</td></tr>
                <tr><td><b>810</b> Invoice</td><td>You → Flxpoint</td><td>Billing</td><td>Within 24 h of shipping</td></tr>
                <tr><td><b>997</b> Functional ack</td><td>Both</td><td>Receipt</td><td>Per file</td></tr>
              </tbody>
            </table>
          </div>
          <h3>Envelope</h3>
          <ul>
            <li>Qualifier <code>ZZ</code>. Receiver ID <code>FLXPOINT</code>. Sender and receiver IDs padded to exactly 15 characters.</li>
            <li>Version <code>004010VICS</code> (GS08) and <code>00401</code> (ISA12). Control number ISA13 increments every file.</li>
            <li>ISA15 is <code>T</code> while testing, <code>P</code> once live. Both sides switch together.</li>
            <li>Drop files in <code>/in</code>; read 850s and 997s from <code>/out</code>. Don't delete from <code>/out</code>.</li>
          </ul>
          <h3>Test, then go live</h3>
          <ol className="doc-steps">
            <li>Send a test 846. We check it the moment it lands and show any line Flxpoint would reject.</li>
            <li>We send test 850s. Answer each with a 997, then an 855, 856 and 810.</li>
            <li>Check every file in Flxpector, Flxpoint's free EDI validator, before sending.</li>
            <li>When all test documents pass, both sides switch ISA15 to <code>P</code> and watch the first real order.</li>
          </ol>
          <p className="small-text muted">An 846 carries only item IDs and quantities. Product names, descriptions and images come by file.</p>
        </section>
    ),
    mixed: (
        <section id="mixed">
          <h2>Mixed</h2>
          <p>Each job can use its own method. A common mix: stock by API for speed and tracking by an emailed file because the warehouse already works that way; or orders and tracking by file, or EDI orders with a catalog file for product details.</p>
          <h3>How it works</h3>
          <ol className="doc-steps">
            <li>Pick one way for each of the four jobs: catalog, price and quantity, orders, tracking.</li>
            <li>The page lists the connections that mix needs (for example File, then API) and walks you through each one in turn.</li>
            <li>Orders and tracking by file, email or web page need no connection of their own; you confirm them on the orders step. Emailed tracking files are only read from contacts you listed.</li>
          </ol>
          <h3>What can go with what</h3>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Job</th><th>Ways</th><th>Rule</th></tr></thead>
              <tbody>
                <tr><td><b>Catalog</b></td><td>Shopify, file, API</td><td>Not EDI: an 846 carries only item IDs and quantities, no names or prices.</td></tr>
                <tr><td><b>Price and quantity</b></td><td>Same as the catalog, or API or EDI</td><td>A Shopify or file stock feed needs the catalog from the same place.</td></tr>
                <tr><td><b>Orders</b></td><td>File, email, or a connection you already use</td><td>Orders by API, EDI or Shopify need your products or stock to connect that way.</td></tr>
                <tr><td><b>Tracking</b></td><td>File, emailed file, web page, or the way orders went out</td><td>Tracking by API, EDI or Shopify must follow orders sent that way, so the shipment points at the order.</td></tr>
              </tbody>
            </table>
          </div>
          <p className="small-text muted">Each job uses exactly one way, so two systems never acknowledge the same order and ship it twice.</p>
        </section>
    ),
    errors: (
        <section id="errors">
          <h2>Common errors and fixes</h2>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>{forSupplier ? 'What you see' : 'What the supplier sees'}</th><th>What it means</th><th>Fix</th></tr></thead>
              <tbody>
                <tr><td>“We couldn’t reach your server”</td><td>Wrong host or port, or a firewall</td><td>Check host and port 22, allow Flxpoint's IPs</td></tr>
                <tr><td>“That password didn’t work”</td><td>Wrong credentials</td><td>Re-enter, or hand the step to IT</td></tr>
                <tr><td>“We can’t read this file”</td><td>PDF, image or an empty sheet</td><td>Save as CSV or Excel, one header row</td></tr>
                <tr><td>“Missing columns”</td><td>A required field isn't mapped</td><td>Map it, or add the column</td></tr>
                <tr><td>“UPC looks like 8.12E+11”</td><td>Excel turned it into a number</td><td>Format the column as text</td></tr>
                <tr><td><code>FLX-846-005</code></td><td>CTT line in an 846</td><td>Remove the CTT line</td></tr>
                <tr><td><code>FLX-846-008</code></td><td>A segment Flxpoint doesn't read, like a DTM inside the item list</td><td>Remove it; the whole file is rejected otherwise</td></tr>
                <tr><td><code>FLX-846-006</code></td><td>An item with no quantity</td><td>One QTY*33 line per item</td></tr>
                <tr><td>429 Too Many Requests</td><td>Over 2 API calls per second</td><td>Wait for Retry-After; batch up to 50 variants</td></tr>
              </tbody>
            </table>
          </div>
        </section>
    ),
    security: (
        <section id="security">
          <h2>Security</h2>
          <ul>
            <li>Passwords, keys and tokens go only into the setup page, never email. The page says so at every step that asks for one.</li>
            <li>{forSupplier ? 'Your setup link opens only your company’s setup and expires in 30 days. Coastline can turn it off and send a new one at any time.' : 'Invite links open one supplier’s setup and expire in 30 days. In production they’d be signed, single-use sign-in links.'}</li>
            <li>API tokens are shown once and scoped to one source. Regenerating one revokes the old one.</li>
            <li>For your own SFTP server, give us the public key only and limit the user to one folder.</li>
            {forSupplier
              ? <li>Coastline never asks for a password by email or phone. If someone does, don’t reply; tell your Coastline contact.</li>
              : <li>AI (Claude, by Anthropic) only sees what it needs: a price list or a pasted note the supplier chose to have read, column names with 5 example values, or issue titles for Dana’s summary. Never passwords, keys or tax IDs.</li>}
          </ul>
        </section>
    ),
    glossary: (
        <section id="glossary">
          <h2>Glossary</h2>
          <dl className="glossary">
            {[
              ['SKU', 'Your product code. Each product and size gets its own.'],
              ['UPC', 'The 12-digit barcode number.'],
              ['Cost', 'Your price to Coastline (wholesale).'],
              ['MSRP / retail', 'The price shoppers pay.'],
              ['MAP', 'Minimum advertised price. The lowest price a product may be shown at.'],
              ['Fulfillment request', 'Flxpoint’s word for an order sent to a supplier.'],
              ['Source', 'Flxpoint’s word for a supplier connection.'],
              ['SFTP', 'A secure way to move files between servers.'],
              ['846 / 850 / 856 / 810', 'EDI documents for inventory, orders, ship notices and invoices.'],
              ['ISA / GS', 'The envelope around every EDI file: who sent it, to whom, which version.'],
            ].map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}
          </dl>
        </section>
    ),
  }
  useEffect(() => { if (focus) document.getElementById(focus)?.scrollIntoView({ block: 'start' }) }, [focus])
  // Scrolling updates the # in place (no new history entry), so a refresh lands on the same section.
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return
      setActive(e.target.id)
      document.title = `${label} · ${TOC.find(([id]) => id === e.target.id)?.[1]} · Coastline Living`
      history.replaceState(null, '', `#/resources/${e.target.id}`)
    }), { rootMargin: '-20% 0px -70% 0px' })
    TOC.forEach(([id]) => { const el = document.getElementById(id); if (el) io.observe(el) })
    return () => io.disconnect()
  }, [])

  return (
    <main className="page docs">
      <nav className="docs-toc" aria-label="On this page">
        <p className="muted small-text">{label}</p>
        {toc.map(([id, text]) => <a key={id} href={`#/resources/${id}`} onClick={jump(id)} aria-current={active === id ? 'true' : undefined}>{text}{id === mine && <span className="pill">Yours</span>}</a>)}
      </nav>

      <article className="docs-body">
        <header className="hero-card">
          <svg className="hero-card-waves" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
            {[40, 75, 110, 145, 180].map((y, i) => <path key={y} d={`M0 ${y}c50-30 100-30 150 0s100 30 150 0 100-30 150 0`} fill="none" stroke="#fff" strokeWidth="2" opacity={0.08 + i * 0.03} />)}
          </svg>
          <p className="hero-card-kicker">Coastline Living · Powered by Flxpoint</p>
          <h1>{forSupplier ? 'Your setup guide' : 'Supplier setup guides'}</h1>
          <p>{forSupplier
            ? `Everything ${guide.name} needs to connect to Coastline, in plain steps. ${mine ? 'Your connection method comes first; the others are here if you change your mind.' : 'Pick the method that matches how you run your shop.'}`
            : 'How a supplier gets from an invite to live products, and how to set up each way of connecting. Internal: suppliers see their own shorter guide, without Flxpoint job names, charts or AI notes.'}</p>
          <div className="hero-card-chips">
            {methods.map((id) => (
              <a key={id} href={`#/resources/${id}`} onClick={jump(id)}><b>{CHIPS[id][0]}</b><span>{id === mine ? 'Your method' : CHIPS[id][1]}</span></a>
            ))}
          </div>
        </header>

        {order.map((id) => <Fragment key={id}>{sections[id]}</Fragment>)}
      </article>
    </main>
  )
}

function Chart({ src, title, note }: { src: string; title: string; note?: string }) {
  return (
    <figure className="chart">
      <iframe src={`/charts/${src}`} title={title} loading="lazy" />
      <figcaption className="row" style={{ justifyContent: 'space-between' }}>
        <span className="small-text muted">{note ?? title}</span>
        <a className="btn quiet small" href={`/charts/${src}`} target="_blank" rel="noreferrer">Open full screen</a>
      </figcaption>
    </figure>
  )
}
