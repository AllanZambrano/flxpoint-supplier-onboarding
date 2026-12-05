import { FIELDS, money, type FieldKey, type Mapping, type ParsedFile } from './feed.ts'

/** What the matching card sends when code couldn't match every needed column. Only headers and a few example values. */
export interface ColumnsInput {
  fields: { key: FieldKey; label: string; hint: string }[]
  columns: { header: string; samples: string[] }[]
}
export type Confidence = 'high' | 'medium' | 'low'
export interface ColumnMatch { field: FieldKey; header: string; confidence: Confidence; why: string }

export const SAMPLES = 5
export const SAMPLE_CHARS = 60
export const MAX_COLUMNS = 60
export const MONEY_FIELDS: FieldKey[] = ['cost', 'price', 'map']

/** Ask Claude only when a needed field is still unmatched and some column is still unused. */
export function columnsToAsk(file: ParsedFile, map: Mapping, required: FieldKey[]): ColumnsInput | null {
  const used = new Set(Object.values(map))
  const fields = FIELDS.filter((f) => !map[f.key]).map(({ key, label, hint }) => ({ key, label, hint }))
  const headers = file.headers.filter((h) => h && !used.has(h))
  // Whole rows, blanks kept in place, so value i of every column comes from the same product (cost vs retail compares pairs).
  const rows = file.rows.filter((r) => headers.some((h) => r[h]?.trim())).slice(0, SAMPLES)
  const columns = headers.map((header) => ({ header, samples: rows.map((r) => (r[header] ?? '').trim().slice(0, SAMPLE_CHARS)) }))
  if (!required.some((k) => !map[k]) || !columns.length) return null
  return { fields, columns }
}

const fits: Partial<Record<FieldKey, (v: string) => boolean>> = {
  cost: (v) => money(v) !== null,
  price: (v) => money(v) !== null,
  map: (v) => money(v) !== null,
  qty: (v) => /^-?\d+$/.test(v.replace(/,/g, '')),
  upc: (v) => /^\d{12,14}$/.test(v),
  weight: (v) => !Number.isNaN(Number(v)),
}

/** Code checks on Claude's answer: only real fields and headers, no doubles, and the values must fit the field. */
export function checkMatches(input: ColumnsInput, matches: ColumnMatch[]): ColumnMatch[] {
  const asked = new Set(input.fields.map((f) => f.key))
  const samples = new Map(input.columns.map((c) => [c.header, c.samples]))
  const rank: Record<Confidence, number> = { high: 0, medium: 1, low: 2 }
  const out: ColumnMatch[] = []
  for (const m of [...matches].sort((a, b) => rank[a.confidence] - rank[b.confidence])) {
    if (!asked.has(m.field) || !samples.has(m.header)) continue
    if (out.some((o) => o.field === m.field || o.header === m.header)) continue
    const vals = samples.get(m.header)!.filter(Boolean)
    const test = fits[m.field]
    const ok = !test || !vals.length || vals.filter(test).length >= Math.min(3, vals.length)
    out.push(ok ? { ...m } : { ...m, confidence: 'low', why: `${m.why} But the example values don't look like a ${FIELDS.find((f) => f.key === m.field)!.label.toLowerCase()}.` })
  }
  // Price to us above retail in the examples means one of the two is the wrong column.
  const cost = out.find((m) => m.field === 'cost'), price = out.find((m) => m.field === 'price')
  if (cost && price) {
    const c = samples.get(cost.header)!.map(money), p = samples.get(price.header)!.map(money)
    if (c.some((v, i) => v !== null && p[i] != null && v > p[i]!)) for (const m of [cost, price]) {
      m.confidence = 'low'
      m.why = `${m.why} But in your examples the price to us is higher than retail, so check these two.`
    }
  }
  return out
}

