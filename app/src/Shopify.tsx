import { useMemo, useState } from 'react'
import { FileProblem, loadSample, Upload, useFile } from './Engine'
import { useHandoff } from './Handoff'
import { matchPriceList, SHOPIFY_CATALOG } from './lib/data'
import { readPolicyNotes } from './lib/feed'
import { AI_ACCEPT, AiReader, aiKind, PasteBox, type Source } from './PriceListAI'
import type { Flow } from './Supplier'
import { BusyButton, Check, Modal, Progress, SecurityNote, usd } from './ui'

const SAMPLE_CSV = 'saltmarsh-candle-co_price-list_emailed.csv'
const SAMPLE_PDF = 'saltmarsh-candle-co_price-list.pdf'
const SAMPLE_EMAIL = 'saltmarsh-candle-co_price-list_email.txt'
const SAMPLE_PHOTO = 'saltmarsh-candle-co_price-list_photo.jpg'

export function ShopifyPath({ flow, onBack, onDone, stockBy }: { flow: Flow; onBack: () => void; onDone: (n: number) => void; stockBy?: string }) {
  const { supplier } = flow
  const [store, setStore] = useState('saltmarsh-candle-co')
  const [installing, setInstalling] = useState(false)
  const [connected, setConnected] = useState(false)
  const [costWay, setCostWay] = useState<'list' | 'discount' | null>(null)
  const [discount, setDiscount] = useState(50)
  const [list, setList, clearList, markChecked] = useFile()
  const [notImage, setNotImage] = useState('')
  const [ai, setAi] = useState<Source | 'paste' | null>(null) // a PDF, photo or pasted email on its way through Claude
  const csvSample = () => { setAi(null); loadSample(SAMPLE_CSV).then((t) => setList(t, SAMPLE_CSV)) }
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [dropshipExtra, setDropshipExtra] = useState('2.00')
  const handoff = useHandoff(flow, 'installing the Shopify app', { name: 'Theo Morales', email: 'theo@saltmarsh-example.com' })

  const matches = useMemo(() => (list?.checked ? matchPriceList(list.file) : null), [list])
  const policy = list?.checked ? readPolicyNotes(list.file.notes) : null
  const madeToOrder = matches?.filter((m) => m.madeToOrder) ?? []
  const retailMatches = matches?.every((m) => m.priceListRetail === m.item.retail)
  const unpriced = matches?.filter((m) => m.cost === null) ?? []

  const costsReady = costWay === 'discount' || (costWay === 'list' && matches)
  const questions = costWay === 'list' && policy
    ? [unpriced.length && 'unpriced', policy.dropshipPricingDiffers && 'dropship', madeToOrder.length && 'mto', (policy.noAmazon || policy.mapIsRetail) && 'map'].filter(Boolean) as string[]
    : []
  const open = questions.filter((q) => !answers[q])
  const excludeCustom = answers.mto === 'yes'
  const custom = (m: { item: { product: string } }) => excludeCustom && /custom label/i.test(m.item.product)
  // Only products with a price to Coastline can go live; unpriced ones wait for a fuller list.
  const count = matches ? matches.filter((m) => m.cost !== null && !custom(m)).length : SHOPIFY_CATALOG.length - (excludeCustom ? 1 : 0)

  return (
    <section className="stack">
      <h1>Connect your Shopify store</h1>
      <p className="lede">{stockBy ? `Your products come straight from Shopify. Stock and price changes come by ${stockBy}, as you chose in your mix.` : "Your products and stock come straight from Shopify, so there's no file to keep up to date."}</p>

      <div className="card stack">
        <div className="panel-title"><h2>Install the Flxpoint app</h2>{connected ? <span className="pill ok">Connected</span> : handoff.button}</div>
        {!connected && <p className="muted small-text">You'll need to be able to sign in to your Shopify admin. If someone else runs your store, send this step to them.</p>}
        {handoff.notice}
        {handoff.waiting ? null : !connected ? (
          <>
            <label className="field" style={{ maxWidth: 420 }}>Your Shopify store
              <div className="row" style={{ flexWrap: 'nowrap', marginTop: 5 }}>
                <input style={{ marginTop: 0 }} value={store} onChange={(e) => setStore(e.target.value)} />
                <span className="muted">.myshopify.com</span>
              </div>
            </label>
            {store && !/^[a-z0-9][a-z0-9-]*$/i.test(store) && <p className="err-line" role="alert">Use just the store name from your Shopify address, like saltmarsh-candle-co: letters, numbers and dashes.</p>}
            <div className="row">
              <button className="btn" disabled={!/^[a-z0-9][a-z0-9-]*$/i.test(store)} onClick={() => setInstalling(true)}>Install in Shopify</button>
              <span className="muted small-text">Opens Shopify. You approve once, then come back here.</span>
            </div>
          </>
        ) : (
          <p className="ok-line"><Check size={14} /> {store}.myshopify.com is connected. We found {SHOPIFY_CATALOG.length} products.</p>
        )}
        <SecurityNote>No access key to copy or email. Shopify connects the app to Coastline directly.</SecurityNote>
      </div>

      {connected && (
        <div className="card stack">
          <div className="panel-title"><h2>What does Coastline pay you?</h2></div>
          <p>Shopify has the prices <i>your shoppers</i> pay, like {usd(SHOPIFY_CATALOG[0].retail)} for a {SHOPIFY_CATALOG[0].product.toLowerCase()}. Coastline needs your price to them, so we don't list your retail price as their cost.</p>
          <div className="choices two">
            <button className="choice" aria-pressed={costWay === 'list'} onClick={() => setCostWay('list')}>
              <b>Upload my wholesale price list</b><span>Your spreadsheet, a PDF, or a photo of it. No SKUs needed.</span>
            </button>
            <button className="choice" aria-pressed={costWay === 'discount'} onClick={() => setCostWay('discount')}>
              <b>Use a discount off retail</b><span>One percentage for everything.</span>
            </button>
          </div>
          {costWay === 'discount' && (
            <label className="field" style={{ maxWidth: 260 }}>Coastline pays retail minus (%)
              <input type="number" min={1} max={90} value={discount} onChange={(e) => setDiscount(+e.target.value)} />
            </label>
          )}
          {costWay === 'list' && !list && !ai && (
            <>
              <Upload onFile={setList} accept={AI_ACCEPT}
                onRaw={(f) => { const kind = aiKind(f); if (kind === 'other-image') setNotImage(f.name); else if (kind) { setNotImage(''); setAi({ kind, file: f }) } return !!kind }}
                samples={[{ label: 'Use my emailed price list (sample)', file: SAMPLE_CSV }]}
                extra={([['pdf', SAMPLE_PDF, 'application/pdf', 'Use my price list PDF (sample)'], ['image', SAMPLE_PHOTO, 'image/jpeg', 'Use a photo of my price list (sample)']] as const).map(([kind, name, type, label]) => (
                  <button key={name} className="btn quiet" onClick={() => fetch(`/samples/${name}`).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => setAi({ kind, file: new File([b], name, { type }) })).catch(() => setNotImage(`the sample ${kind === 'pdf' ? 'PDF' : 'photo'}`))}>{label}</button>
                ))}
                hint="A spreadsheet (CSV), a PDF, or a photo of your printed list." />
              {notImage && <p className="err-line" role="alert">We can’t read {notImage}. Save it as a JPG, PNG or PDF and try again.</p>}
              <p className="small-text muted">No file? <button className="link" onClick={() => setAi('paste')}>Paste the email with your prices instead</button>. PDFs, photos and pasted text are read by an AI service (Anthropic) to fill in the table; spreadsheets are read in your browser.</p>
            </>
          )}
          {costWay === 'list' && !list && ai === 'paste' && (
            <PasteBox sample={SAMPLE_EMAIL} onCancel={() => setAi(null)} onRead={(text) => setAi({ kind: 'text', name: 'your email', text })} />
          )}
          {costWay === 'list' && !list && ai && ai !== 'paste' && (
            <AiReader source={ai} onCancel={() => setAi(null)} onCsvSample={csvSample} onUse={(csv, name) => { setAi(null); setList(csv, name) }} />
          )}
          {costWay === 'list' && list?.problem && <FileProblem text={list.problem} onRetry={clearList} />}
          {costWay === 'list' && list && !list.problem && !list.checked && (
            <Progress onDone={markChecked} lines={[
              `Reading your price list (${list.file.rows.length} rows)`,
              `Matching it to your ${SHOPIFY_CATALOG.length} Shopify products by name, scent and size`,
              'Looking for pricing notes',
            ]} />
          )}
          {costWay === 'list' && list && matches && (
            <div className="stack">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <p className="ok-line"><Check size={14} /> Matched {matches.filter((m) => m.cost !== null).length} of {matches.length} Shopify products to your price list by product, scent and size.</p>
                <button className="btn quiet small" onClick={clearList}>Use a different file</button>
              </div>
              {retailMatches && <p className="small-text muted">Your Shopify prices match the "Suggested Retail" column, so we used "Wholesale" as your price to Coastline.</p>}
              <div className="table-wrap" style={{ maxHeight: 300 }}>
                <table className="data">
                  <thead><tr><th>Shopify product</th><th>From your list</th><th className="num">Retail (Shopify)</th><th className="num">Price to Coastline</th><th className="num">Stock</th></tr></thead>
                  <tbody>
                    {matches.map((m) => (
                      <tr key={m.item.sku}>
                        <td>{m.item.product}{m.item.scent && ` · ${m.item.scent}`}{m.item.size && ` · ${m.item.size}`}<div className="muted small-text">{m.item.sku}</div></td>
                        <td className="small-text">{m.cost !== null ? <span className="pill ok">Matched</span> : <span className="pill warn">Not found</span>}</td>
                        <td className="num">{usd(m.item.retail)}</td><td className="num">{usd(m.cost)}</td><td className="num">{m.item.qty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {costWay === 'list' && policy && (
        <div className="stack">
          <h2>A few things we noticed</h2>
          {unpriced.length > 0 && (
            <Question id="unpriced" answers={answers} setAnswers={setAnswers} title={`${unpriced.length} Shopify product${unpriced.length === 1 ? ' isn’t' : 's aren’t'} on your price list`}
              body={<>{unpriced.map((m) => m.item.product + (m.item.scent ? ` (${m.item.scent})` : '')).join(' and ')} {unpriced.length === 1 ? 'has' : 'have'} no price to Coastline, so we can’t list {unpriced.length === 1 ? 'it' : 'them'} yet. Leave {unpriced.length === 1 ? 'it' : 'them'} out for now, or use a different file above that includes {unpriced.length === 1 ? 'it' : 'them'}.</>}
              options={[['leave', 'Leave them out for now']]} />
          )}
          {policy.dropshipPricingDiffers && (
            <Question id="dropship" answers={answers} setAnswers={setAnswers} title="Is wholesale also your dropship price?"
              body={<>Your price list says <q>Call or text Jenna for dropship pricing!!</q> Coastline orders ship one at a time, straight to shoppers.</>}
              options={[['same', 'Yes, same price'], ['extra', 'No, add a per-item fee']]}
              extra={answers.dropship === 'extra' && (
                <label className="field" style={{ maxWidth: 220, marginTop: 10 }}>Extra per item ($)<input value={dropshipExtra} onChange={(e) => setDropshipExtra(e.target.value)} /></label>
              )} />
          )}
          {madeToOrder.length > 0 && (
            <Question id="mto" answers={answers} setAnswers={setAnswers} title={`${madeToOrder.length} products show 0 in Shopify, but you make them to order`}
              body={<>{madeToOrder.map((m) => `${m.item.product} (${m.item.scent})`).join(' and ')} would never show as available. We can list them as always available with 5–7 days to ship. The Custom Label Candle needs the shopper's label text, which Coastline's store can't collect yet, so we'd leave it out for now.</>}
              options={[['yes', 'List the diffuser as made to order, leave out custom labels'], ['no', 'Only sell what’s in stock']]} />
          )}
          {(policy.noAmazon || policy.mapIsRetail) && (
            <Question id="map" answers={answers} setAnswers={setAnswers} title="Your pricing rules"
              body={<>Your price list says <q>{policy.quote.replace(/\*/g, '').trim()}</q> So your <b>MAP</b> (the lowest price Coastline may advertise) will be your suggested retail price, and Coastline won't list your products on Amazon.</>}
              options={[['ok', 'That’s right'], ['amazon-only', 'Only the Amazon rule, no MAP']]} />
          )}
        </div>
      )}

      {costsReady && (
        <div className={`ready ${open.length ? 'blocked' : ''}`}>
          <div>
            <b>{open.length ? `Answer ${open.length} more to continue` : `${count} products ready to go live`}</b>
            <p className="small-text muted">Stock updates come from Shopify {supplier.req.frequency.toLowerCase()}.</p>
          </div>
          <button className="btn" disabled={open.length > 0} onClick={() => onDone(count)}>Continue</button>
        </div>
      )}

      <div className="footer-bar"><button className="btn quiet" onClick={onBack}>Back</button><span /></div>
      {handoff.modal}

      {installing && (
        <Modal title="Shopify (simulated)" onClose={() => setInstalling(false)}>
          <div className="sim">
            <div className="sim-head">{store}.myshopify.com/admin · Install app</div>
            <div className="sim-body stack">
              <h3>Flxpoint wants to connect to your store for Coastline Living</h3>
              <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--ink-2)' }}>
                <li>See your products, prices and stock</li>
                <li>Create Coastline's orders in your store</li>
                <li>See fulfillments and tracking numbers</li>
              </ul>
              <p className="small-text muted">Coastline’s orders show up in your Shopify admin like any other order, so you ship them the way you already do. The app can’t change your products or prices, and it never touches payments.</p>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn quiet" onClick={() => setInstalling(false)}>Cancel</button>
                <BusyButton className="btn" busyText="Installing…" ms={1400} onClick={() => { setInstalling(false); setConnected(true); handoff.handBack() }}>Install app</BusyButton>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </section>
  )
}

function Question({ id, title, body, options, answers, setAnswers, extra }: {
  id: string; title: string; body: React.ReactNode; options: [string, string][]
  answers: Record<string, string>; setAnswers: (a: Record<string, string>) => void; extra?: React.ReactNode
}) {
  const picked = options.find(([k]) => k === answers[id])
  return (
    <div className={`issue ${picked ? 'resolved' : 'check'}`}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3>{title}</h3>
        {picked && <span className="pill ok">{picked[1]}</span>}
      </div>
      {!picked && <p>{body}</p>}
      <div className="row">
        {!picked && options.map(([k, label]) => <button key={k} className="btn small secondary" onClick={() => setAnswers({ ...answers, [id]: k })}>{label}</button>)}
        {picked && <button className="btn quiet small" onClick={() => { const a = { ...answers }; delete a[id]; setAnswers(a) }}>Change</button>}
      </div>
      {extra}
    </div>
  )
}
