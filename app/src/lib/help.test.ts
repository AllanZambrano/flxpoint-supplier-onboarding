import { expect, test } from 'vitest'
import { checkAnswer, handle, type HelpAnswer } from '../../server/help'

const context = { step: 3, stepName: 'Your products', path: 'files', fields: ['SKU'], frequency: 'Every 4 hours', handlingDays: 3 }
const msg = (role: string, text: string) => ({ role, text })
const post = (b: unknown) => new Request('http://x/api/help', { method: 'POST', body: JSON.stringify(b) })
const ok: HelpAnswer = { answer: 'Hi', section: 'files', forDana: false }

test('help handler: bad body, more than 6 messages, last message not from user -> 400', async () => {
  expect((await handle(post({}))).status).toBe(400)
  expect((await handle(new Request('http://x', { method: 'POST', body: 'nope' }))).status).toBe(400)
  expect((await handle(post({ messages: Array(7).fill(msg('user', 'hi')), context }))).status).toBe(400)
  expect((await handle(post({ messages: [msg('user', 'hi'), msg('assistant', 'hello')], context }))).status).toBe(400)
  expect((await handle(post({ messages: [msg('system', 'hi')], context }))).status).toBe(400)
  expect((await handle(post({ messages: [msg('user', 'hi')], context: { ...context, step: 'x' } }))).status).toBe(400)
})

test('help handler: 1001-char message -> 413, good input -> answer, no key -> 503', async () => {
  expect((await handle(post({ messages: [msg('user', 'x'.repeat(1001))], context }))).status).toBe(413)
  const good = await handle(post({ messages: [msg('user', 'hi')], context }), undefined, async () => ok)
  expect(await good.json()).toEqual(ok)
  const noKey = await handle(post({ messages: [msg('user', 'hi')], context }), undefined, async () => { throw new Error('Could not resolve authentication method. Expected the apiKey') })
  expect(noKey.status).toBe(503)
})

test('a section the model made up becomes null, long answers are trimmed', () => {
  expect(checkAnswer({ answer: 'a', section: 'pricing', forDana: false }).section).toBeNull()
  expect(checkAnswer({ answer: 'a', section: 'edi', forDana: true })).toEqual({ answer: 'a', section: 'edi', forDana: true })
  expect(checkAnswer({ answer: 'x'.repeat(900), section: null, forDana: false }).answer).toHaveLength(800)
})
