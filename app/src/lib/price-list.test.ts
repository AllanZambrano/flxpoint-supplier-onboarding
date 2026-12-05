import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { handle } from '../../server/price-list'
import { matchPriceList } from './data'
import { readFile, readPolicyNotes } from './feed'
import { rowsToCsv, tidy, type ListRow, type ReadList } from './price-list'

const csv = readFileSync('public/samples/saltmarsh-candle-co_price-list_emailed.csv', 'utf8')
const original = readFile(csv)
const money = (s: string) => (s ? Number(s.replace(/[$,]/g, '')) : null)
/** What a perfect AI read of the sample would return. */
const perfect: ReadList = {
  rows: original.rows.map((r): ListRow => ({ product: r.Product, scent: r.Scent || null, size: r.Size || null, wholesale: money(r.Wholesale), retail: money(r['Suggested Retail']), inStock: r['In stock?'] || null, notes: r.Notes || null })),
  notes: original.notes,
  unsure: [],
}

describe('AI price list → existing CSV path', () => {
  it('round-trips to the same matches and policy notes as the CSV', () => {
    const back = readFile(rowsToCsv(perfect))
    const strip = (m: ReturnType<typeof matchPriceList>) => m.map(({ item, cost, priceListRetail, madeToOrder }) => [item.sku, cost, priceListRetail, madeToOrder])
    expect(strip(matchPriceList(back))).toEqual(strip(matchPriceList(original)))
    expect(readPolicyNotes(back.notes)).toEqual(readPolicyNotes(original.notes))
    expect(matchPriceList(back).filter((m) => m.cost !== null).length).toBeGreaterThan(10)
  })

  it('drops nameless rows, keeps unsure indexes pointing at the right row, flags cost above retail', () => {
    const r = tidy({
      rows: [{ ...perfect.rows[0], product: '' }, { ...perfect.rows[1], wholesale: 50, retail: 38 }, perfect.rows[2]],
      notes: [' x ', ''],
      unsure: [{ row: 0, field: 'size', why: 'gone' }, { row: 2, field: 'retail', why: 'smudged' }],
    })
    expect(r.rows).toHaveLength(2)
    expect(r.notes).toEqual(['x'])
    expect(r.unsure).toContainEqual({ row: 1, field: 'retail', why: 'smudged' })
    expect(r.unsure.find((u) => u.row === 0)?.field).toBe('wholesale') // the $50 > $38 row, flagged not fixed
    expect(r.rows[0].wholesale).toBe(50)
  })

  it('matches the way people actually write sizes and scents ("3 x 4oz", "any scent")', () => {
    const loose = perfect.rows.map((r) => ({ ...r, size: r.size?.replace(/ oz/, 'oz') ?? null, scent: r.scent === 'Any' ? 'any scent' : r.scent }))
    expect(matchPriceList(readFile(rowsToCsv({ rows: loose, notes: [] }))).every((m) => m.cost !== null)).toBe(true)
  })

  it('quotes notes with commas so they stay one cell', () => {
    expect(readFile(rowsToCsv({ rows: perfect.rows, notes: ['Questions? a, b, c'] })).notes).toEqual(['Questions? a, b, c'])
  })
})

describe('/api/price-list handler', () => {
  const req = (body: unknown) => new Request('http://x/api/price-list', { method: 'POST', body: JSON.stringify(body) })
  const fake = async () => perfect

  it('rejects bad and oversized input before calling the model', async () => {
    expect((await handle(req({ kind: 'zip', name: 'a', data: 'x' }), 'k', fake)).status).toBe(400)
    expect((await handle(req({ kind: 'image', name: 'a.bmp', data: 'x', mediaType: 'image/bmp' }), 'k', fake)).status).toBe(400)
    expect((await handle(req({ kind: 'text', name: 'a', data: 'x'.repeat(20_001) }), 'k', fake)).status).toBe(413)
    expect((await handle(req({ kind: 'pdf', name: 'a.pdf', data: 'x'.repeat(7_000_000) }), 'k', fake)).status).toBe(413)
  })

  it('returns the rows on success', async () => {
    const r = await handle(req({ kind: 'text', name: 'email', data: 'Classic Jar Candle $11' }), 'k', fake)
    expect(r.status).toBe(200)
    expect((await r.json()).rows).toHaveLength(perfect.rows.length)
  })

  it('turns a cut-off or unreadable answer into a plain message, never raw errors', async () => {
    const long = await handle(req({ kind: 'text', name: 'e', data: 'x' }), 'k', async () => { throw new Error('too-long') })
    expect(long.status).toBe(422)
    expect((await long.json()).error).toMatch(/spreadsheet/)
    const parse = await handle(req({ kind: 'text', name: 'e', data: 'x' }), 'k', async () => { throw new Error('Failed to parse structured output: SyntaxError') })
    expect((await parse.json()).error).not.toMatch(/SyntaxError/)
    const boom = await handle(req({ kind: 'text', name: 'e', data: 'x' }), 'k', async () => { throw new Error('secret internal detail') })
    expect((await boom.json()).error).not.toMatch(/secret/)
  })

  it('measures the image limit on the base64 string, as the API does', async () => {
    expect((await handle(req({ kind: 'image', name: 'a.jpg', data: 'x'.repeat(5_300_000), mediaType: 'image/jpeg' }), 'k', fake)).status).toBe(413)
  })

  it('says AI is not connected when the key is missing', async () => {
    const r = await handle(req({ kind: 'text', name: 'email', data: 'hi' }), undefined, async () => { throw new Error('Could not resolve authentication method. Expected the apiKey to be set.') })
    expect(r.status).toBe(503)
  })
})
