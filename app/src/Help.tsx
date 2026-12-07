import { FIELDS } from './lib/feed'
import type { PathKey, Supplier } from './lib/data'
import { AskBox, type HelpContext } from './AskHelp'

const STEP_NAMES = ['', 'Welcome', 'How you run your shop', 'Your products', 'Orders and shipping', 'Review and send']

/** What the help bot is told about where the supplier is. */
export const helpContext = (step: number, path: PathKey | undefined, supplier: Supplier): HelpContext => ({
  step, stepName: STEP_NAMES[step] ?? '', path,
  fields: FIELDS.filter((f) => supplier.req.fields.includes(f.key)).map((f) => f.label),
  frequency: supplier.req.frequency, handlingDays: supplier.req.handlingDays,
})

/** Flxpoint's own vendor guides (checked Dec 6, 2026). Mixed uses each job's guide, so none here. */
const FLX_GUIDES: Partial<Record<PathKey, [string, string]>> = {
  files: ['Flxpoint: reading a Google Sheet or file', 'https://help.flxpoint.com/kb/platform-based-sources/csv-xlsx-file-as-a-source'],
  shopify: ['Flxpoint: if you can’t install apps on your store', 'https://help.flxpoint.com/en_US/sources/vendors-shopify-custom-app'],
  api: ['Flxpoint API help center', 'https://www.apihelpcenter.flxpoint.com'],
  edi: ['Flxpoint EDI help center', 'https://www.edihelpcenter.flxpoint.com'],
}

/** Right-hand panel on wide screens: what this step needs and who to ask. */
export function HelpPanel({ step, path, supplier, openGuide, onAskDana }: { step: number; path?: PathKey; supplier: Supplier; openGuide: (section?: string) => void; onAskDana?: (q: string) => void }) {
  const fields = FIELDS.filter((f) => supplier.req.fields.includes(f.key)).map((f) => f.label)
  const tips: Record<number, { title: string; items: string[] }> = {
    1: { title: 'Have these handy', items: [
      path === 'shopify' ? 'Your Shopify admin login' : 'Your product list or price sheet, in any format',
      'Who handles orders and who handles invoices',
      'The carriers you ship with',
    ] },
    2: { title: 'Not sure which to pick?', items: [
      'Shopify: your products already live in your Shopify store.',
      'Files: you keep a spreadsheet or your system can export one.',
      'API or EDI: you have developers or an EDI team. You can hand that step to them.',
      'You can come back and change this.',
    ] },
    3: { title: 'What Coastline reads', items: [
      ...fields.map((f) => f),
      'Messy file? We flag each problem here and you fix it on this page.',
    ] },
    4: { title: 'What a Coastline order includes', items: [
      'Order number, like CL-1042',
      'SKU, quantity and your price',
      'The shopper’s name and shipping address',
      `Ship within ${supplier.req.handlingDays} business days, then send tracking back`,
    ] },
    5: { title: 'After you send', items: [
      'Dana reviews your setup, usually the same day.',
      'Nothing goes live until she approves it.',
      'Your full catalog imports on the first night.',
    ] },
  }
  const t = tips[Math.min(step, 5)]
  if (step > 5) return null
  return (
    <aside className="help" aria-label="Help for this step">
      <div className="card">
        <h3>{t.title}</h3>
        <ul>{t.items.map((i) => <li key={i}>{i}</li>)}</ul>
        <button className="btn quiet small" style={{ marginTop: 10, paddingLeft: 0 }} onClick={() => openGuide(step >= 3 && path ? path : step === 4 ? 'jobs' : 'how')}>
          {step >= 3 && path ? `Read the ${path === 'files' ? 'files' : path === 'api' ? 'API' : path === 'edi' ? 'EDI' : path === 'shopify' ? 'Shopify' : 'mixed'} setup guide` : 'How setup works'}
        </button>
        {step >= 3 && path && FLX_GUIDES[path] && <a className="help-guide" href={FLX_GUIDES[path]![1]} target="_blank" rel="noreferrer">{FLX_GUIDES[path]![0]} (new tab)</a>}
      </div>
      {onAskDana && <div className="card"><h3>Ask a question</h3><AskBox context={helpContext(step, path, supplier)} onAskDana={onAskDana} onOpenGuide={openGuide} /></div>}
      <div className="card help-contact">
        <span className="avatar" aria-hidden="true">DR</span>
        <div>
          <b>Questions? Ask Dana</b>
          <span>Ops Manager at Coastline Living</span>
          <a href="mailto:dana@coastline-example.com">dana@coastline-example.com</a>
        </div>
      </div>
    </aside>
  )
}
