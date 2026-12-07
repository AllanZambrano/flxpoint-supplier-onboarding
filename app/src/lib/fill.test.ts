import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { findIssues, readFile, suggestMapping, type FieldKey } from './feed'
import { checkFill, type FillInput } from './fill'
import { handle } from '../../server/fill'

const REQUIRED: FieldKey[] = ['sku', 'title', 'cost', 'price', 'qty']
const sample = (n: string) => readFileSync(new URL(`../../public/samples/${n}`, import.meta.url), 'utf8')

test('blank SKUs become a fill-in table, not a re-upload', () => {
  const file = readFile(sample('ridgeline-distribution_inventory-feed_missing-skus.csv'))
  const fill = findIssues(file, suggestMapping(file.headers), REQUIRED).find((i) => i.id === 'fill-sku')
  expect(fill?.fill).toMatchObject({ field: 'sku', column: false })
  expect(fill?.fill?.rows).toHaveLength(3)
})

test('once filled, the issue is gone', () => {
  const file = readFile(sample('ridgeline-distribution_inventory-feed_missing-skus.csv'))
  const map = suggestMapping(file.headers)
  const rows = findIssues(file, map, REQUIRED).find((i) => i.id === 'fill-sku')!.fill!.rows
  const codes = ['RD-10040', 'RD-10061', 'RD-10081']
  const filled = { ...file, rows: file.rows.map((r, i) => (rows.includes(i) ? { ...r, [map.sku!]: codes[rows.indexOf(i)] } : r)) }
  expect(findIssues(filled, map, REQUIRED).map((i) => i.id)).not.toContain('fill-sku')
})

const input: FillInput = { field: 'sku', label: 'SKU', rows: [{ id: 8, name: 'LED Lantern' }, { id: 14, name: 'Trekking Poles Carbon' }], text: 'Lantern - RD-10040\nCarbon poles - RD-10061' }

test('code keeps only values that appear in the paste, for rows that were asked, once each', () => {
  expect(checkFill(input, [
    { id: 8, value: ' RD-10040 ' },
    { id: 8, value: 'RD-10061' },  // second value for the same row
    { id: 14, value: 'RD-99999' }, // not in the paste: invented
    { id: 99, value: 'RD-10061' }, // row not asked
  ])).toEqual([{ id: 8, value: 'RD-10040' }])
})

test('fill handler: bad body 400, too much text 413, no key 503', async () => {
  const post = (b: unknown) => new Request('http://x/api/fill', { method: 'POST', body: JSON.stringify(b) })
  expect((await handle(post({}))).status).toBe(400)
  expect((await handle(post({ ...input, field: 'password' }))).status).toBe(400)
  expect((await handle(post({ ...input, text: 'x'.repeat(10_001) }))).status).toBe(413)
  const noKey = await handle(post(input), undefined, async () => { throw new Error('Could not resolve authentication method. Expected the apiKey') })
  expect(noKey.status).toBe(503)
  const ok = await handle(post(input), undefined, async (i) => checkFill(i, [{ id: 14, value: 'RD-10061' }]))
  expect(await ok.json()).toEqual({ values: [{ id: 14, value: 'RD-10061' }] })
})

test('a pasted value keeps the paste’s spelling and must be a whole code, not part of one', () => {
  const i = { ...input, text: 'Lantern - RD-10040' }
  expect(checkFill(i, [{ id: 8, value: 'rd-10040' }])).toEqual([{ id: 8, value: 'RD-10040' }])
  expect(checkFill(i, [{ id: 8, value: 'RD-1004' }])).toEqual([])
})

test('blank SKUs are not reported as duplicates or listed in other issues', () => {
  const file = readFile(sample('ridgeline-distribution_inventory-feed_missing-skus.csv'))
  const issues = findIssues(file, suggestMapping(file.headers), REQUIRED)
  expect(issues.find((i) => i.id === 'dup-sku')?.rows).toEqual(['RD-10031'])
  expect(issues.filter((i) => i.id !== 'fill-sku').every((i) => !i.rows.includes(''))).toBe(true)
})

test('bad quantities can be typed in: a fixed row leaves the card', () => {
  const file = readFile(sample('ridgeline-distribution_inventory-feed_missing-skus.csv'))
  const map = suggestMapping(file.headers)
  const qty = findIssues(file, map, REQUIRED).find((i) => i.id === 'qty-not-number')!
  expect(qty.fill?.rows.length).toBeGreaterThan(1)
  const [first, ...rest] = qty.fill!.rows
  const fixed = { ...file, rows: file.rows.map((r, i) => (i === first ? { ...r, [map.qty!]: '12' } : r)) }
  expect(findIssues(fixed, map, REQUIRED).find((i) => i.id === 'qty-not-number')!.fill!.rows).toEqual(rest)
})
