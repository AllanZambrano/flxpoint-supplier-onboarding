import { expect, test } from 'vitest'
import { checkPush } from './api'

test('API push: plain-English errors per variant', () => {
  const r = checkPush(JSON.stringify([
    { sku: 'A-1', cost: 10, msrp: 20, map: 18, quantity: 5 },
    { sku: 'A-2', cost: '$12.00', msrp: 24, quantity: '12' },
    { sku: 'A-1', cost: 30, msrp: 20, quantity: 1 },
    { cost: 1, quantity: 1 },
  ]))
  expect(r.error).toBeUndefined()
  expect(r.results.map((x) => x.ok)).toEqual([true, false, false, false])
  expect(r.results[1].errors.join(' ')).toMatch(/cost is text.*quantity is text|quantity is text.*cost is text/)
  expect(r.results[2].errors.join(' ')).toMatch(/twice.*higher than msrp/)
  expect(r.results[3].errors).toContain('Missing sku.')
})

test('API push: body-level problems', () => {
  expect(checkPush('[{"sku": "A"').error).toMatch(/valid JSON/)
  expect(checkPush('{"sku":"A"}').error).toMatch(/list of variants/)
  expect(checkPush(JSON.stringify(Array.from({ length: 51 }, (_, i) => ({ sku: `S${i}`, cost: 1, quantity: 1 })))).error).toMatch(/up to 50/)
})
