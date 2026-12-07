import type { FieldKey, ParsedFile } from './feed'
import { money } from './feed'

export type PathKey = 'shopify' | 'files' | 'api' | 'edi' | 'mixed'

export interface Requirements {
  fields: FieldKey[]
  frequency: string
  handlingDays: number
}

/** The optional business step. `terms` other than Coastline's Net 30 is a request Dana answers at approval. */
export interface Business { terms: 'Net 30' | 'Net 45' | 'Net 60'; w9: string; returns: 'standard' | 'defective' | 'none' }

export interface JobSummary { name: string; how: string; when: string }

export interface Supplier {
  id: string
  name: string
  contact: string
  email: string
  path?: PathKey
  step: number // 0 = not opened, 1-5 = supplier step, 6 = sent for review
  waitingOn: string
  lastActivity: string
  stalled: boolean
  status: 'invited' | 'in progress' | 'ready for review' | 'live'
  productCount?: number
  minutes?: number // supplier minutes spent in the flow, once sent
  linkActive?: boolean // false once Coastline turns off the setup link
  cleanups?: string[] // clean-up rules Coastline applies to this supplier's EDI files (ids from lib/edi CLEANUPS)
  paused?: boolean // live supplier with jobs switched off
  jobs?: JobSummary[]
  /** Per-job ways when the supplier picked Mixed. */
  mix?: import('./mix').Mix
  business?: Business
  /** Dana already chased this stalled supplier; it stays stalled but no longer needs her. */
  nudged?: boolean
  req: Requirements
}

export const DEFAULT_REQ: Requirements = {
  fields: ['sku', 'title', 'cost', 'price', 'qty', 'map', 'upc'],
  frequency: 'Every 4 hours',
  handlingDays: 3,
}

export const REQUIRED_ALWAYS: FieldKey[] = ['sku', 'title', 'cost', 'qty']

export const SEED: Supplier[] = [
  { id: 'saltmarsh', name: 'Saltmarsh Candle Co.', contact: 'Jenna Morales', email: 'jenna@saltmarsh-example.com', step: 0, waitingOn: 'Jenna Morales', lastActivity: 'Invited today', stalled: false, status: 'invited', req: DEFAULT_REQ },
  { id: 'ridgeline', name: 'Ridgeline Distribution', contact: 'Marcus Webb (sales)', email: 'marcus@ridgeline-example.com', step: 0, waitingOn: 'Marcus Webb', lastActivity: 'Invited today', stalled: false, status: 'invited', req: DEFAULT_REQ },
  { id: 'summit', name: 'Summit National', contact: 'EDI team', email: 'edi@summit-example.com', path: 'edi', step: 3, waitingOn: 'Summit EDI team', lastActivity: '4 days ago · reminded twice', stalled: true, status: 'in progress', req: DEFAULT_REQ },
  { id: 'harbor', name: 'Harbor Linen Works', contact: 'Ana Ortiz', email: 'ana@harbor-example.com', path: 'shopify', step: 6, waitingOn: 'You', lastActivity: 'Sent for review 1 hour ago · took 11 min', stalled: false, status: 'ready for review', productCount: 48, minutes: 11, business: { terms: 'Net 45', w9: 'harbor-linen-works_w9_signed.pdf', returns: 'defective' }, req: DEFAULT_REQ },
  { id: 'northfork', name: 'Northfork Rug Co.', contact: 'Leah Park', email: 'leah@northfork-example.com', path: 'files', step: 3, waitingOn: 'Dev Patel (IT)', lastActivity: 'Leah sent the server details to Dev · 3 h ago', stalled: false, status: 'in progress', req: DEFAULT_REQ },
  { id: 'lumen', name: 'Lumen Glassworks', contact: 'Owen Hart', email: 'owen@lumen-example.com', path: 'shopify', step: 4, waitingOn: 'Owen Hart', lastActivity: 'Active 25 min ago', stalled: false, status: 'in progress', req: DEFAULT_REQ },
  { id: 'cedar', name: 'Cedar & Pine Goods', contact: 'Maya Chen', email: 'maya@cedarpine-example.com', step: 1, waitingOn: 'Maya Chen', lastActivity: 'Opened the link yesterday', stalled: false, status: 'in progress', req: DEFAULT_REQ },
  { id: 'larkspur', name: 'Larkspur Ceramics', contact: 'Sam Lee', email: 'sam@larkspur-example.com', path: 'files', step: 6, waitingOn: '—', lastActivity: 'Live since Nov 21 · took 14 min', stalled: false, status: 'live', productCount: 112, minutes: 14, req: DEFAULT_REQ },
  { id: 'pinecrest', name: 'Pinecrest Pottery', contact: 'Rosa Diaz', email: 'rosa@pinecrest-example.com', path: 'shopify', step: 6, waitingOn: '—', lastActivity: 'Live since Nov 18 · took 9 min', stalled: false, status: 'live', productCount: 36, minutes: 9, req: DEFAULT_REQ },
  { id: 'bayside', name: 'Bayside Textiles', contact: 'Tom Reyes', email: 'tom@bayside-example.com', path: 'files', step: 6, waitingOn: '—', lastActivity: 'Live since Nov 12 · took 21 min', stalled: false, status: 'live', productCount: 240, minutes: 21, req: DEFAULT_REQ },
  { id: 'driftwood', name: 'Driftwood Home Supply', contact: 'API team', email: 'api@driftwood-example.com', path: 'api', step: 6, waitingOn: '—', lastActivity: 'Live since Nov 4 · took 18 min', stalled: false, status: 'live', productCount: 1380, minutes: 18, req: DEFAULT_REQ },
  { id: 'marlow', name: 'Marlow Candle Co.', contact: 'Iris Chen', email: 'iris@marlow-example.com', path: 'mixed', mix: { catalog: 'files', stock: 'api', orders: 'files', tracking: 'files' }, step: 6, waitingOn: '—', lastActivity: 'Live since Nov 26 · took 23 min', stalled: false, status: 'live', productCount: 64, minutes: 23, req: DEFAULT_REQ },
]

export interface Activity { who: string; text: string; when: string }

export const SEED_ACTIVITY: Activity[] = [
  { who: 'Harbor Linen Works', text: 'sent 48 products for your review', when: '1 h ago' },
  { who: 'Lumen Glassworks', text: 'connected their Shopify store', when: '2 h ago' },
  { who: 'Northfork Rug Co.', text: 'Leah sent the server details to Dev Patel (IT)', when: '3 h ago' },
  { who: 'Summit National', text: 'got a second automatic reminder', when: 'Yesterday' },
  { who: 'Cedar & Pine Goods', text: 'opened their setup link', when: 'Yesterday' },
  { who: 'Larkspur Ceramics', text: 'went live with 112 products', when: 'Nov 21' },
]

/** What the Flxpoint Shopify app reads from Saltmarsh's store (mocked). Prices here are retail. */
export const SHOPIFY_CATALOG = [
  ['SM-CJ-SSD-08', 'Classic Jar Candle', 'Sea Salt & Driftwood', '8 oz', 24, 40],
  ['SM-CJ-SSD-16', 'Classic Jar Candle', 'Sea Salt & Driftwood', '16 oz', 38, 22],
  ['SM-CJ-FC-08', 'Classic Jar Candle', 'Fig & Cedar', '8 oz', 24, 6],
  ['SM-CJ-FC-16', 'Classic Jar Candle', 'Fig & Cedar', '16 oz', 38, 0],
  ['SM-CJ-MG-08', 'Classic Jar Candle', 'Marsh Grass', '8 oz', 24, 31],
  ['SM-CJ-MG-16', 'Classic Jar Candle', 'Marsh Grass', '16 oz', 38, 18],
  ['SM-TT-SSD', 'Travel Tin', 'Sea Salt + Driftwood', '4 oz', 14, 55],
  ['SM-TT-FC', 'Travel Tin', 'Fig and Cedar', '4 oz', 14, 48],
  ['SM-TT-MG', 'Travel Tin', 'Marsh Grass', '4 oz', 14, 7],
  ['SM-RD-SSD', 'Reed Diffuser', 'Sea Salt & Driftwood', '100 ml', 32, 12],
  ['SM-RD-FC', 'Reed Diffuser', 'Fig & Cedar', '100 ml', 32, 0],
  ['SM-CL-08', 'Custom Label Candle', 'Any', '8 oz', 34, 0],
  ['SM-GS-3T', 'Holiday Gift Set (3 tins)', 'Assorted', '3 x 4 oz', 36, 15],
  ['SM-GS-2J', 'Holiday Gift Set (2 jars)', 'Assorted', '2 x 8 oz', 44, 9],
  ['SM-ACC-WT', 'Wick Trimmer', '', '', 12, 60],
  ['SM-ACC-CS', 'Candle Snuffer', '', '', 12, 44],
].map(([sku, product, scent, size, retail, qty]) => ({ sku: sku as string, product: product as string, scent: scent as string, size: size as string, retail: retail as number, qty: qty as number }))

export type ShopifyItem = (typeof SHOPIFY_CATALOG)[number]

// "4oz" = "4 oz", "any scent" = "Any": price lists (and AI reads of them) write the same product slightly differently
const norm = (s: string) => s.toLowerCase().replace(/\s*(&|\+|\band\b)\s*/g, ' and ').replace(/\bscents?\b/g, '').replace(/(\d)\s+(?=[a-z])/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim()
const key = (product: string, scent: string, size: string) => [product, scent, size].map(norm).join('|')

export interface Match {
  item: ShopifyItem
  cost: number | null
  priceListRetail: number | null
  madeToOrder: boolean
  note: string
}

/** Matches price-list rows (no SKUs) to Shopify variants by product + scent + size. */
export function matchPriceList(file: ParsedFile): Match[] {
  const byKey = new Map(file.rows.map((r) => [key(r.Product ?? '', r.Scent ?? '', r.Size ?? ''), r]))
  return SHOPIFY_CATALOG.map((item) => {
    const r = byKey.get(key(item.product, item.scent, item.size))
    return {
      item,
      cost: r ? money(r.Wholesale) : null,
      priceListRetail: r ? money(r['Suggested Retail']) : null,
      madeToOrder: !!r && /made to order/i.test(r['In stock?'] ?? ''),
      note: r?.Notes ?? '',
    }
  })
}

export const PATHS: { key: PathKey; short: string; title: string; body: string }[] = [
  { key: 'shopify', short: 'Shopify', title: 'I sell on Shopify', body: 'Install our app once. Your products and stock stay in sync on their own. Prices in a spreadsheet too? Still pick this; you add the price list next.' },
  { key: 'files', short: 'Files (SFTP)', title: 'I keep products in a spreadsheet or file', body: 'Keep it in a Google Sheet we read on a schedule. Or send files to a folder, if your system exports them.' },
  { key: 'api', short: 'API', title: 'My team builds to APIs', body: 'Your developers connect straight to Flxpoint.' },
  { key: 'edi', short: 'EDI', title: 'We trade by EDI', body: 'Your EDI team exchanges standard X12 documents with us.' },
  { key: 'mixed', short: 'Mixed', title: 'A mix of these', body: 'A different way per job, like stock by API and tracking by an emailed file.' },
]
