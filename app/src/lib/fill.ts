import type { FieldKey } from './feed.ts'

/** What the "paste and we'll fill them in" box sends: the rows still missing a value, and what the supplier pasted. */
export interface FillInput { field: FieldKey; label: string; rows: { id: number; name: string }[]; text: string }
export interface FillValue { id: number; value: string }

export const MAX_FILL_ROWS = 200
export const MAX_FILL_TEXT = 10_000

/** Code checks on the AI's answer: only rows that were asked, one value each, and every value must appear word for word in the paste. Nothing invented. */
export function checkFill(input: FillInput, values: FillValue[]): FillValue[] {
  const asked = new Set(input.rows.map((r) => r.id))
  const text = input.text.toLowerCase()
  const out: FillValue[] = []
  for (const v of values) {
    const value = v.value.trim()
    if (!asked.has(v.id) || !value || out.some((o) => o.id === v.id)) continue
    if (!text.includes(value.toLowerCase())) continue
    out.push({ id: v.id, value })
  }
  return out
}
