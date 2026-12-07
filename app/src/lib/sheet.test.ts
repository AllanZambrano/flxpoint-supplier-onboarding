import { expect, test } from 'vitest'
import { exportUrl, parseSheetLink } from './sheet'
import { handle } from '../../server/sheet'

const ID = '1Rdg3LnQx7vKp2WmZ8tYc4HsJ0aEfB9uNqX5oLiT6wPk'
const post = (link: unknown) => new Request('http://x/api/sheet', { method: 'POST', body: JSON.stringify({ link }) })

test('only Google Sheets links, read by id and tab', () => {
  expect(parseSheetLink(`https://docs.google.com/spreadsheets/d/${ID}/edit#gid=42`)).toEqual({ id: ID, gid: '42' })
  expect(parseSheetLink(`https://docs.google.com/document/d/${ID}/edit`)).toBeNull()
  expect(parseSheetLink(`https://evil.example/docs.google.com/spreadsheets/d/${ID}`)).toBeNull()
  expect(parseSheetLink(`https://docs.google.com/spreadsheets/d/${ID}@evil.example/x`)).toBeNull()
  expect(exportUrl(ID, '42')).toBe(`https://docs.google.com/spreadsheets/d/${ID}/export?format=csv&gid=42`)
})

test('reads a shared sheet through the export link it builds itself', async () => {
  let asked = ''
  const get = (async (url: string) => { asked = url; return new Response('SKU,Qty\nA,1\n', { headers: { 'content-type': 'text/csv; charset=utf-8' } }) }) as typeof fetch
  const res = await handle(post(`https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing`), undefined, get)
  expect(res.status).toBe(200)
  expect((await res.json()).csv).toContain('SKU,Qty')
  expect(asked).toBe(exportUrl(ID, null))
})

test('not a sheet 400, not shared 403, too big 413, no answer 504', async () => {
  expect((await handle(post('https://example.com/x'))).status).toBe(400)
  const html = (async () => new Response('<html>Sign in</html>', { headers: { 'content-type': 'text/html' } })) as unknown as typeof fetch
  expect((await handle(post(`https://docs.google.com/spreadsheets/d/${ID}/edit`), undefined, html)).status).toBe(403)
  const huge = (async () => new Response('x'.repeat(2_000_001), { headers: { 'content-type': 'text/csv' } })) as unknown as typeof fetch
  expect((await handle(post(`https://docs.google.com/spreadsheets/d/${ID}/edit`), undefined, huge)).status).toBe(413)
  const down = (async () => { throw new Error('timeout') }) as unknown as typeof fetch
  expect((await handle(post(`https://docs.google.com/spreadsheets/d/${ID}/edit`), undefined, down)).status).toBe(504)
})

test('multi-account links work; publish-to-web links are not sheet links', () => {
  expect(parseSheetLink(`https://docs.google.com/spreadsheets/u/1/d/${ID}/edit`)?.id).toBe(ID)
  expect(parseSheetLink('https://docs.google.com/spreadsheets/d/e/2PACX-1vQabcdefghijklmnopqrstuvwxyz/pubhtml')).toBeNull()
})
