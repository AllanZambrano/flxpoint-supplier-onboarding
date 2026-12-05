/**
 * Price lists read by AI from a PDF, photo or pasted email. The AI only turns the document into these rows;
 * the existing CSV path (readFile, matchPriceList, readPolicyNotes) does everything after the supplier approves them.
 */
export interface ListRow {
  product: string
  scent: string | null
  size: string | null
  wholesale: number | null
  retail: number | null
  inStock: string | null
  notes: string | null
}
export interface Unsure { row: number; field: string; why: string }
export interface ReadList { rows: ListRow[]; notes: string[]; unsure: Unsure[] }

export const MAX_ROWS = 200

/** Code checks on what the model returned: drop nameless rows, cap the count, flag (never fix) a cost above retail. */
export function tidy(r: ReadList): ReadList {
  const kept = r.rows.map((row, i) => ({ row, i })).filter(({ row }) => row.product?.trim()).slice(0, MAX_ROWS)
  const newIndex = new Map(kept.map(({ i }, n) => [i, n]))
  const rows = kept.map(({ row }) => row)
  const unsure = r.unsure.filter((u) => newIndex.has(u.row)).map((u) => ({ ...u, row: newIndex.get(u.row)! }))
  rows.forEach((row, n) => {
    if (row.wholesale != null && row.retail != null && row.wholesale > row.retail && !unsure.some((u) => u.row === n && u.field === 'wholesale'))
      unsure.push({ row: n, field: 'wholesale', why: `Your price to Coastline ($${row.wholesale}) is higher than retail ($${row.retail}). Check both.` })
  })
  return { rows, notes: r.notes.map((n) => n.trim()).filter(Boolean), unsure }
}

const HEADER = ['Product', 'Scent', 'Size', 'Wholesale', 'Suggested Retail', 'In stock?', 'Notes']
const cell = (v: string | number | null) => {
  const s = v == null ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** The same shape as Saltmarsh's emailed CSV, so it goes down the existing path unchanged. */
export function rowsToCsv({ rows, notes }: { rows: { [K in keyof ListRow]: string | number | null }[]; notes: string[] }): string {
  return [
    ...notes.map((n) => cell(n)),
    '',
    HEADER.join(','),
    ...rows.map((r) => [r.product, r.scent, r.size, r.wholesale, r.retail, r.inStock, r.notes].map(cell).join(',')),
  ].join('\n') + '\n'
}
