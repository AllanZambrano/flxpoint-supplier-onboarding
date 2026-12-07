// Reads a supplier's file as-is, suggests a mapping to Coastline's fields, and finds problems in plain English.

export type FieldKey = 'sku' | 'title' | 'cost' | 'price' | 'map' | 'qty' | 'upc' | 'weight'

export const FIELDS: { key: FieldKey; label: string; hint: string; example: string }[] = [
  { key: 'sku', label: 'SKU', hint: 'Your product code, one per product', example: 'CJ-SSD-08' },
  { key: 'title', label: 'Product name', hint: 'What shoppers see', example: 'Classic Jar Candle 8 oz' },
  { key: 'cost', label: 'Your price to us', hint: 'What Coastline pays you', example: '11.00' },
  { key: 'price', label: 'Retail price (MSRP)', hint: 'Suggested price for shoppers', example: '24.00' },
  { key: 'map', label: 'MAP', hint: 'Lowest price we may advertise', example: '24.00' },
  { key: 'qty', label: 'Quantity', hint: 'Units you can ship today', example: '40' },
  { key: 'upc', label: 'UPC', hint: '12-digit barcode', example: '812345670012' },
  { key: 'weight', label: 'Weight (lbs)', hint: 'Shipping weight', example: '0.9' },
]

const SYNONYMS: Record<FieldKey, string[]> = {
  sku: ['sku', 'item #', 'item', 'item number', 'item no', 'itemno', 'product code', 'part #'],
  title: ['description', 'product', 'product name', 'name', 'title', 'desc', 'item desc', 'item description'],
  cost: ['your cost', 'cost', 'wholesale', 'dealer price', 'unit cost', 'whsl', 'whsl price', 'wholesale price'],
  price: ['msrp', 'suggested retail', 'retail', 'retail price', 'srp', 'sugg retail', 'suggested retail price'],
  map: ['map', 'map price', 'min advertised price'],
  qty: ['qty avail', 'qty', 'quantity', 'stock', 'on hand', 'in stock?', 'available', 'qty on hand', 'on hand qty'],
  upc: ['upc', 'gtin', 'barcode', 'ean', 'upc code', 'upc cd'],
  weight: ['wt (lbs)', 'weight', 'wt', 'weight (lbs)', 'ship weight', 'shipping weight'],
}

/** "ITEM_DESC" = "item desc", "Item #" = "item": compare headers the way a person reads them. */
export const normHeader = (h: string) => h.toLowerCase().replace(/[_.\-]+/g, ' ').replace(/[\s#$:?]+$/, '').replace(/\s+/g, ' ').trim()

export type Mapping = Partial<Record<FieldKey, string>>

export interface ParsedFile {
  headers: string[]
  rows: Record<string, string>[]
  notes: string[] // single-cell lines around the table, e.g. "Please do NOT list on Amazon"
}

export function parseCsv(text: string): string[][] {
  const out: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const s = text.replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cell); out.push(row); row = []; cell = ''
    } else cell += c
  }
  if (cell || row.length) { row.push(cell); out.push(row) }
  return out
}

const filled = (r: string[]) => r.filter((c) => c.trim() !== '').length

/** Finds the real header row even when a title or notes sit above it, as in an Excel export. */
export function readFile(text: string): ParsedFile {
  const grid = parseCsv(text)
  const h = grid.findIndex((r) => filled(r) >= 3)
  if (h < 0) return { headers: [], rows: [], notes: [] }
  const headers = grid[h].map((c) => c.trim())
  const notes: string[] = []
  const rows: Record<string, string>[] = []
  grid.forEach((r, i) => {
    if (i === h) return
    if (filled(r) === 1) notes.push(r.find((c) => c.trim())!.trim())
    else if (i > h && filled(r) >= 2) rows.push(Object.fromEntries(headers.map((k, j) => [k, (r[j] ?? '').trim()])))
  })
  return { headers, rows, notes }
}

export function suggestMapping(headers: string[]): Mapping {
  const m: Mapping = {}
  const used = new Set<string>()
  for (const f of FIELDS) {
    const hit = [f.label.toLowerCase(), ...SYNONYMS[f.key]]
      .map((syn) => headers.find((h) => !used.has(h) && normHeader(h) === normHeader(syn)))
      .find(Boolean)
    if (hit) { m[f.key] = hit; used.add(hit) }
  }
  return m
}

export const money = (v: string | undefined) => {
  if (!v) return null
  const n = Number(v.replace(/[$,\s]/g, ''))
  return v.trim() === '' || Number.isNaN(n) ? null : n
}

const toDate = (v: string) => {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]).getTime()
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(v)
  if (us) return new Date(+us[3] < 100 ? 2000 + +us[3] : +us[3], +us[1] - 1, +us[2]).getTime()
  return 0
}

export type Choice = string

export interface Issue {
  id: string
  blocking: boolean
  title: string
  detail: string
  rows: string[] // SKUs affected
  options: { id: Choice; label: string }[]
  /** Values the supplier can type or paste on the page instead of re-uploading. `rows` are indexes into file.rows. */
  fill?: { field: FieldKey; rows: number[]; column: boolean }
}

/** Fields whose fill table opens straight away. For prices, stock and barcodes it sits behind a link, next to the one-click options. */
export const FILLABLE: FieldKey[] = ['sku', 'title']
/** The header a column filled in on the page gets, e.g. "SKU (added here)". */
export const addedHeader = (k: FieldKey) => `${FIELDS.find((f) => f.key === k)!.label} (added here)`

/** A short way to name a row in the fill table: its name plus any colour, size or scent. */
export function rowName(r: Record<string, string>, map: Mapping, headers: string[], field: FieldKey): string {
  const lead = field === 'title' ? r[map.sku ?? ''] : r[map.title ?? '']
  const extra = headers.filter((h) => /colou?r|size|scent|variant|style/i.test(h)).map((h) => r[h]).filter(Boolean)
  const parts = [lead?.trim(), ...extra].filter(Boolean)
  return parts.length ? parts.join(' · ') : Object.values(r).filter(Boolean).slice(0, 2).join(' · ')
}

export interface Product {
  sku: string
  title: string
  cost: number | null
  price: number | null
  map: number | null
  qty: number | null
  upc: string
  weight: string
}

/** Rows other rows point to as "Parent Item" are product groups, not sellable products. */
function parentSkus(file: ParsedFile) {
  const col = file.headers.find((h) => /parent/i.test(h))
  return new Set(col ? file.rows.map((r) => r[col]).filter(Boolean) : [])
}

export function findIssues(file: ParsedFile, map: Mapping, required: FieldKey[]): Issue[] {
  const issues: Issue[] = []
  const parentSet = parentSkus(file)
  const sellable = file.rows.map((r, i) => [r, i] as const).filter(([r]) => !parentSet.has(r[map.sku ?? '']))
  // SKU and name can be typed or pasted on the page: a whole missing column, or a few blank cells.
  for (const k of FILLABLE.filter((f) => required.includes(f))) {
    const label = FIELDS.find((f) => f.key === k)!.label
    if (!map[k]) {
      issues.push({ id: `fill-${k}`, blocking: true, title: `Your file has no ${label} column`, detail: `Coastline needs a ${label.toLowerCase()} for every product. If the column has a different name, pick it in the matching above. Otherwise, add them here.`, rows: [], options: [], fill: { field: k, rows: sellable.map(([, i]) => i), column: true } })
      continue
    }
    const blank = sellable.filter(([r]) => !r[map[k]!]?.trim())
    if (blank.length) issues.push({ id: `fill-${k}`, blocking: true, title: `${blank.length} ${blank.length === 1 ? 'product has' : 'products have'} no ${k === 'sku' ? label : label.toLowerCase()}`, detail: `Add ${blank.length === 1 ? 'it' : 'them'} here, no need to upload the file again.`, rows: k === 'sku' ? [''] : blank.map(([r]) => r[map.sku ?? '']), options: [{ id: 'hide', label: 'Hide these products for now' }], fill: { field: k, rows: blank.map(([, i]) => i), column: false } })
  }
  const missing = required.filter((k) => !map[k] && !FILLABLE.includes(k))
  if (missing.length) {
    const names = missing.map((k) => FIELDS.find((f) => f.key === k)!.label)
    issues.push({
      id: 'missing-columns', blocking: true,
      title: `Your file has no ${names.join(', ')} column`,
      detail: `Coastline needs ${names.join(' and ')} for every product. If the column has a different name, pick it in the matching above. If it isn't in your file, add it and upload again.`,
      rows: [], options: [],
    })
  }
  const parents = parentSkus(file)
  const rows = file.rows.filter((r) => !parents.has(r[map.sku ?? '']))
  const sku = (r: Record<string, string>) => r[map.sku ?? ''] ?? ''
  const fix = (field: FieldKey, bad: Record<string, string>[]) => ({ field, rows: bad.map((r) => file.rows.indexOf(r)), column: false })

  if (map.qty) {
    const bad = rows.filter((r) => !/^\d+$/.test(r[map.qty!]))
    if (bad.length) issues.push({
      id: 'qty-not-number', blocking: true,
      title: `${bad.length} quantities aren't whole numbers`,
      detail: `We found ${[...new Set(bad.map((r) => `"${r[map.qty!] || 'blank'}"`))].join(', ')}. We need a count of units you can ship. Safe option: read "50+" as 50, and treat "In Stock", "N/A", blanks and negative numbers as 0 until your next file.`,
      rows: bad.map(sku).filter(Boolean),
      options: [{ id: 'safe', label: 'Use the safe option' }, { id: 'hide', label: 'Hide these products for now' }],
      fill: fix('qty', bad),
    })
  }
  if (map.upc) {
    const bad = rows.filter((r) => /e\+/i.test(r[map.upc!]))
    if (bad.length) issues.push({
      id: 'upc-excel', blocking: false,
      title: `Excel shortened ${bad.length} barcodes`,
      detail: `UPCs like "${bad[0][map.upc]}" were turned into scientific notation, so the real digits are lost and we can't rebuild them. Next time, format the UPC column as Text before saving. For now these products can go live without a UPC.`,
      rows: bad.map(sku).filter(Boolean),
      options: [{ id: 'skip-upc', label: 'Go live without these UPCs' }, { id: 'reupload', label: "I'll fix the file and upload again" }],
      fill: fix('upc', bad),
    })
  }
  if (map.sku) {
    const seen = new Map<string, number>()
    rows.forEach((r) => { if (sku(r)) seen.set(sku(r), (seen.get(sku(r)) ?? 0) + 1) }) // blank SKUs are fill-sku's, not duplicates
    const dups = [...seen].filter(([, n]) => n > 1).map(([s]) => s)
    if (dups.length) issues.push({
      id: 'dup-sku', blocking: true,
      title: `${dups.length === 1 ? 'A SKU appears' : `${dups.length} SKUs appear`} more than once`,
      detail: `${dups.join(', ')} ${dups.length === 1 ? 'is' : 'are'} listed twice with different quantities. Each SKU should appear once. We can keep the most recently updated row.`,
      rows: dups,
      options: [{ id: 'newest', label: 'Keep the newest row' }],
    })
  }
  if (map.cost && map.price) {
    const bad = rows.filter((r) => (money(r[map.cost!]) ?? 0) > (money(r[map.price!]) ?? Infinity))
    for (const r of bad) {
      const c = money(r[map.cost!])!
      issues.push({
        id: `cost-high-${sku(r)}`, blocking: true,
        title: `${sku(r)} costs more than it sells for`,
        detail: `Your price to us is $${c.toFixed(2)} but the retail price is $${money(r[map.price!])!.toFixed(2)}, so Coastline would lose money on every sale. Is it a typo for $${(c / 10).toFixed(2)}?`,
        rows: [sku(r)],
        options: [{ id: 'tenth', label: `Yes, use $${(c / 10).toFixed(2)}` }, { id: 'keep', label: `No, $${c.toFixed(2)} is right` }, { id: 'hide', label: 'Hide this product' }],
        fill: fix('cost', [r]),
      })
    }
  }
  if (map.map) {
    const badRows = rows.filter((r) => money(r[map.map!]) === null)
    const bad = [...new Set(badRows.map(sku))]
    if (bad.length) issues.push({
      id: 'map-missing', blocking: false,
      title: `${bad.length} ${bad.length === 1 ? 'product has' : 'products have'} no MAP`,
      detail: `MAP is the lowest price Coastline may advertise. ${bad.join(', ')} ${bad.length === 1 ? 'shows' : 'show'} "N/A" or nothing. Should Coastline use the retail price as the MAP, or is there no minimum for these?`,
      rows: bad.filter(Boolean),
      options: [{ id: 'retail', label: 'Use the retail price as MAP' }, { id: 'none', label: 'No minimum for these' }],
      fill: fix('map', badRows),
    })
  }
  if (map.cost) {
    const bad = rows.filter((r) => money(r[map.cost!]) === null)
    if (bad.length) issues.push({
      id: 'no-cost', blocking: true,
      title: `${bad.length} ${bad.length === 1 ? 'product has' : 'products have'} no price to us`,
      detail: `${bad.map(sku).join(', ')} ${bad.length === 1 ? 'has' : 'have'} an empty cost. Without it Coastline can't list the product.`,
      rows: bad.map(sku).filter(Boolean),
      options: [{ id: 'hide', label: 'Hide until the next file' }],
      fill: fix('cost', bad),
    })
  }
  return issues
}

/** Applies the supplier's answers and returns the products that will go live. */
export function buildProducts(file: ParsedFile, map: Mapping, issues: Issue[], answers: Record<string, Choice>): Product[] {
  const parents = parentSkus(file)
  const get = (r: Record<string, string>, k: FieldKey) => (map[k] ? r[map[k]!] ?? '' : '')
  let rows = file.rows.filter((r) => !parents.has(get(r, 'sku')))
  const hidden = new Set<string>()
  for (const i of issues) if (answers[i.id] === 'hide') i.rows.forEach((s) => hidden.add(s))

  if (answers['dup-sku'] === 'newest') {
    const best = new Map<string, Record<string, string>>()
    const dateCol = file.headers.find((h) => /updated|date/i.test(h))
    for (const r of rows) {
      const prev = best.get(get(r, 'sku'))
      if (!prev || (dateCol && toDate(r[dateCol]) > toDate(prev[dateCol]))) best.set(get(r, 'sku'), r)
    }
    rows = [...best.values()]
  }
  return rows
    .filter((r) => !hidden.has(get(r, 'sku')))
    .map((r) => {
      const s = get(r, 'sku')
      let cost = money(get(r, 'cost'))
      if (cost !== null && answers[`cost-high-${s}`] === 'tenth') cost = Math.round(cost * 10) / 100
      const q = get(r, 'qty')
      const qty = /^\d+$/.test(q) ? +q : /^(\d+)\+$/.test(q) && answers['qty-not-number'] === 'safe' ? parseInt(q) : answers['qty-not-number'] === 'safe' ? 0 : null
      const upc = get(r, 'upc')
      const price = money(get(r, 'price'))
      const mapPrice = money(get(r, 'map')) ?? (answers['map-missing'] === 'retail' ? price : null)
      return {
        sku: s, title: get(r, 'title'), cost, price, map: mapPrice,
        qty, upc: /e\+/i.test(upc) ? '' : upc, weight: get(r, 'weight'),
      }
    })
}

export const isResolved = (i: Issue, answers: Record<string, Choice>) => i.options.length > 0 && !!answers[i.id]

/** Spots policy notes written in free text, e.g. at the bottom of an emailed price list. */
export function readPolicyNotes(notes: string[]) {
  const text = notes.join(' ')
  return {
    noAmazon: /amazon/i.test(text),
    mapIsRetail: /below (our )?(suggested )?retail/i.test(text),
    dropshipPricingDiffers: /dropship pricing/i.test(text),
    quote: notes.find((n) => /amazon|retail/i.test(n)) ?? '',
  }
}

/** Plain-English reason a file can't be used, or null if it reads fine. */
export function fileProblem(name: string, text: string, file: ParsedFile): string | null {
  if (/\.(xlsx|xls|numbers)$/i.test(name)) return `${name} is a spreadsheet file, and we need a CSV. In Excel or Google Sheets, choose File, then Save As (or Download), then CSV, and upload that.`
  if (/\.pdf$/i.test(name)) return `${name} is a PDF, so we can't read the rows in it. Export your product list as a CSV from your spreadsheet or system instead.`
  if (!text.trim()) return `${name} is empty. Check that you picked the right file.`
  if (text.includes('\u0000') || !file.headers.length) return `We couldn't find a table in ${name}. Save it as a CSV with one row per product and column names in the first row.`
  if (!file.rows.length) return `${name} has column names but no products under them.`
  return null
}

export function templateCsv(fields: FieldKey[]) {
  const f = FIELDS.filter((x) => fields.includes(x.key))
  return `${f.map((x) => x.label).join(',')}\n${f.map((x) => x.example).join(',')}\n`
}
