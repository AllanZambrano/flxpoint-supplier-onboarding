/**
 * Checks a PUT /inventory/variants body the way Flxpoint would, in plain English.
 * Field names from Flxpoint's inventory reference (research/flxpoint-docs.md §2, §5): sku required, quantity an integer, up to 50 variants a call.
 */
export interface VariantResult { sku: string; ok: boolean; errors: string[] }
export interface PushCheck { error?: string; results: VariantResult[] }

const NUMBER_FIELDS = ['cost', 'msrp', 'map'] as const

export function checkPush(body: string, required: string[] = ['sku', 'quantity', 'cost']): PushCheck {
  let data: unknown
  try { data = JSON.parse(body) } catch (e) {
    return { error: `That isn’t valid JSON (${e instanceof Error ? e.message.replace(/^JSON\.parse: /, '') : 'parse error'}). Check for a missing comma or quote.`, results: [] }
  }
  if (!Array.isArray(data)) return { error: 'Send a list of variants: the body should start with [ and end with ].', results: [] }
  if (data.length === 0) return { error: 'The list is empty. Send at least one variant.', results: [] }
  if (data.length > 50) return { error: `That’s ${data.length} variants. Send up to 50 per call and split the rest into more calls.`, results: [] }

  const seen = new Set<string>()
  const results = data.map((v, i): VariantResult => {
    const errors: string[] = []
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return { sku: `#${i + 1}`, ok: false, errors: ['Each variant must be an object like { "sku": … }.'] }
    const o = v as Record<string, unknown>
    const sku = typeof o.sku === 'string' ? o.sku.trim() : ''
    if (!sku) errors.push('Missing sku.')
    else if (seen.has(sku)) errors.push('This sku appears twice in the same call; only the first would be kept.')
    seen.add(sku)
    if ('quantity' in o) {
      const q = o.quantity
      if (typeof q === 'string') errors.push(`quantity is text ("${q}"). Send a whole number without quotes.`)
      else if (typeof q !== 'number' || !Number.isInteger(q) || q < 0) errors.push('quantity must be a whole number, 0 or more.')
    } else if (required.includes('quantity')) errors.push('Missing quantity.')
    for (const f of NUMBER_FIELDS) {
      if (!(f in o)) { if (required.includes(f)) errors.push(`Missing ${f}.`); continue }
      const n = o[f]
      if (typeof n === 'string') errors.push(`${f} is text ("${n}"). Send a number without quotes or a currency sign.`)
      else if (typeof n !== 'number' || n < 0) errors.push(`${f} must be a number, 0 or more.`)
    }
    if (typeof o.cost === 'number' && typeof o.msrp === 'number' && o.cost > o.msrp) errors.push(`cost (${o.cost}) is higher than msrp (${o.msrp}). Is one of them in the wrong field?`)
    return { sku: sku || `#${i + 1}`, ok: errors.length === 0, errors }
  })
  return { results }
}
