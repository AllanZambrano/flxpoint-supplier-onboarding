import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { CLEANUPS, cleanFile, fix846, read846 } from './edi'

test('Summit 846: reads 5 items and flags what Flxpoint rejects', () => {
  const r = read846(readFileSync(new URL('../../public/samples/summit-national_edi-846-sample.edi', import.meta.url), 'utf8'))
  expect(r.sender).toBe('SUMMITNATL')
  expect(r.receiver).toBe('FLXPOINT')
  expect(r.items).toHaveLength(5)
  expect(r.items[0]).toMatchObject({ sku: 'SN-448812', upc: '081234998812', cost: 64.5, qty: 125 })
  expect(r.issues.map((i) => i.code).sort()).toEqual(['ENV-ISA15', 'FLX-846-005', 'FLX-846-008', 'FLX-846-BIA'])
})

test('the corrected Summit file passes and keeps all 5 items', async () => {
  const { fix846 } = await import('./edi')
  const raw = readFileSync(new URL('../../public/samples/summit-national_edi-846-sample.edi', import.meta.url), 'utf8')
  const r = read846(fix846(raw, 'SUMMITNATL'))
  expect(r.issues).toEqual([])
  expect(r.items).toHaveLength(5)
  expect(r.testMode).toBe(true)
  expect(r.version).toBe('004010VICS') // GS08 follows the version picked on the page
  expect(r.lines.find((l) => l.startsWith('SE*'))).toBe(`SE*${r.lines.findIndex((l) => l.startsWith('SE*')) - r.lines.findIndex((l) => l.startsWith('ST*')) + 1}*0001`)
})

const SUMMIT = () => readFileSync(new URL('../../public/samples/summit-national_edi-846-sample.edi', import.meta.url), 'utf8')
const ALL = CLEANUPS.map((r) => r.id)
const keep = (r: ReturnType<typeof read846>) => r.items.map(({ sku, qty, cost }) => ({ sku, qty, cost }))

test('clean-up rules: all 4 clear Summit’s file and keep the same 5 items as the corrected sample', () => {
  const c = cleanFile(SUMMIT(), ALL)
  const r = read846(c.text)
  expect(r.issues).toEqual([])
  expect(keep(r)).toEqual(keep(read846(fix846(SUMMIT(), 'SUMMITNATL'))))
  expect(r.items).toHaveLength(5)
  const [st, se] = [r.lines.findIndex((l) => l.startsWith('ST*')), r.lines.findIndex((l) => l.startsWith('SE*'))]
  expect(r.lines[se]).toBe(`SE*${se - st + 1}*0001`)
  expect(c.applied.map((a) => a.id).sort()).toEqual(['bia', 'ctt', 'testflag', 'unread'])
})

test('clean-up rules: the 3 safe ones leave only the BIA02 check', () => {
  const safe = CLEANUPS.filter((r) => !r.ask).map((r) => r.id)
  expect(read846(cleanFile(SUMMIT(), safe).text).issues.map((i) => i.code)).toEqual(['FLX-846-BIA'])
})

test('clean-up rules: a clean file is returned byte for byte', () => {
  const clean = fix846(SUMMIT(), 'SUMMITNATL')
  expect(cleanFile(clean, ALL)).toEqual({ text: clean, applied: [] })
})

test('clean-up rules never fix a missing quantity or a wrong receiver', () => {
  const noQty = SUMMIT().replace('QTY*33*42*EA~\n', '')
  expect(read846(cleanFile(noQty, ALL).text).issues.map((i) => i.code)).toContain('FLX-846-006')
  const wrongTo = SUMMIT().replace('*ZZ*FLXPOINT      ', '*ZZ*OTHERCO        ')
  expect(read846(cleanFile(wrongTo, ALL).text).issues.map((i) => i.code)).toContain('ENV-ISA08')
})

test('clean-up rules keep a second transaction set whole', () => {
  const two = SUMMIT().replace(/GE\*/, 'ST*846*0002~\nBIA*00*MM*INV2*20261204~\nLIN**SK*X1~\nQTY*33*3*EA~\nSE*5*0002~\nGE*')
  const r = read846(two)
  expect(r.issues.filter((i) => i.code === 'FLX-846-008').map((i) => r.lines[i.line - 1].split('*')[0])).toEqual(['DTM'])
  const out = cleanFile(two, ALL).text
  expect(out).toContain('ST*846*0002')
  expect(out).toContain('BIA*00*MM*INV2')
})
