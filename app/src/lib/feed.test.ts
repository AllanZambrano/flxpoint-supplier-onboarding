import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { buildProducts, fileProblem, findIssues, readFile, readPolicyNotes, suggestMapping, templateCsv, type FieldKey } from './feed'

const sample = (n: string) => readFileSync(new URL(`../../public/samples/${n}`, import.meta.url), 'utf8')
const REQUIRED: FieldKey[] = ['sku', 'title', 'cost', 'price', 'qty']

test('Ridgeline feed: maps every column and finds the planted problems', () => {
  const file = readFile(sample('ridgeline-distribution_inventory-feed_ftp.csv'))
  const map = suggestMapping(file.headers)
  expect(map).toMatchObject({ sku: 'Item #', title: 'Description', cost: 'Your Cost', price: 'MSRP', map: 'MAP', qty: 'Qty Avail', upc: 'UPC' })
  const ids = findIssues(file, map, REQUIRED).map((i) => i.id)
  expect(ids).toEqual(['qty-not-number', 'upc-excel', 'dup-sku', 'cost-high-RD-10050', 'map-missing', 'no-cost'])
})

test('Ridgeline feed: answers produce clean products', () => {
  const file = readFile(sample('ridgeline-distribution_inventory-feed_ftp.csv'))
  const map = suggestMapping(file.headers)
  const issues = findIssues(file, map, REQUIRED)
  const p = buildProducts(file, map, issues, { 'qty-not-number': 'safe', 'upc-excel': 'skip-upc', 'dup-sku': 'newest', 'cost-high-RD-10050': 'tenth', 'map-missing': 'retail', 'no-cost': 'hide' })
  const by = Object.fromEntries(p.map((x) => [x.sku, x]))
  expect(by['RD-10020']).toBeUndefined() // parent row, not a product
  expect(by['RD-10041']).toBeUndefined() // hidden: no cost
  expect(by['RD-10031'].qty).toBe(38) // newest of the two rows
  expect(p.filter((x) => x.sku === 'RD-10031')).toHaveLength(1)
  expect(by['RD-10023'].qty).toBe(50)
  expect(by['RD-10024'].qty).toBe(0)
  expect(by['RD-10032'].qty).toBe(0)
  expect(by['RD-10023'].upc).toBe('')
  expect(by['RD-10050'].cost).toBe(3.1)
  expect(by['RD-10032'].map).toBe(49.99) // blank MAP filled from retail
  expect(by['RD-10021'].map).toBe(19.99) // real MAP kept
  expect(p.every((x) => x.qty !== null && x.cost !== null)).toBe(true)
})

test('Saltmarsh price list: skips title rows, keeps notes, flags missing SKU', () => {
  const file = readFile(sample('saltmarsh-candle-co_price-list_emailed.csv'))
  expect(file.headers[0]).toBe('Product')
  expect(file.rows).toHaveLength(16)
  const policy = readPolicyNotes(file.notes)
  expect(policy).toMatchObject({ noAmazon: true, mapIsRetail: true, dropshipPricingDiffers: true })
  const issues = findIssues(file, suggestMapping(file.headers), REQUIRED)
  expect(issues[0]).toMatchObject({ id: 'fill-sku', fill: { field: 'sku', column: true } }) // no SKUs: typed in on the page, not re-uploaded
})

test('template maps back onto itself', () => {
  const file = readFile(templateCsv(REQUIRED))
  expect(findIssues(file, suggestMapping(file.headers), REQUIRED)).toEqual([])
})

test('Saltmarsh: every Shopify variant matches a price-list row, even with "+" and "and" spellings', async () => {
  const { matchPriceList } = await import('./data')
  const m = matchPriceList(readFile(sample('saltmarsh-candle-co_price-list_emailed.csv')))
  expect(m.every((x) => x.cost !== null)).toBe(true)
  expect(m.find((x) => x.item.sku === 'SM-TT-SSD')!.cost).toBe(6)
  expect(m.filter((x) => x.madeToOrder).map((x) => x.item.sku)).toEqual(['SM-RD-FC', 'SM-CL-08'])
  expect(m.every((x) => x.priceListRetail === x.item.retail)).toBe(true) // Shopify prices are retail, not cost
})

test('ship days: Tue + Thu means an order can wait up to 3 business days', async () => {
  const { worstWait } = await import('../Orders')
  expect(worstWait([1, 3])).toBe(3)
  expect(worstWait([0, 1, 2, 3, 4])).toBe(1)
  expect(worstWait([2])).toBe(5)
})

test('bad files get a plain-English reason, good ones none', () => {
  const ok = sample('ridgeline-distribution_inventory-feed_ftp.csv')
  expect(fileProblem('feed.csv', ok, readFile(ok))).toBeNull()
  expect(fileProblem('Price List.xlsx', 'PK\u0003\u0004', readFile('PK'))).toMatch(/Save As/)
  expect(fileProblem('empty.csv', '', readFile(''))).toMatch(/empty/)
  expect(fileProblem('notes.csv', 'just one line of text', readFile('just one line of text'))).toMatch(/couldn't find a table/)
  expect(fileProblem('h.csv', 'SKU,Name,Cost\n', readFile('SKU,Name,Cost\n'))).toMatch(/no products/)
})
