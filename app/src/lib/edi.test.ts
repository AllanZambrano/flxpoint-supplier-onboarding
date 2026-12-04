import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { read846 } from './edi'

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
