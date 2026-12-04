import { describe, expect, it } from 'vitest'
import { SEED } from './data'
import { fixListMail, inviteMail, poss } from './mail'

describe('emails', () => {
  it('turns a numbered fix list into list items, not one run-on paragraph', () => {
    const m = fixListMail(SEED[0], 'EDI team', 'Hi team,\n\nPlease fix:\n1. Remove the CTT line\n2. Set ISA15 to T\n\nThanks, Dana')
    expect(m.body).toEqual(['Hi team,', 'Please fix:', '• Remove the CTT line', '• Set ISA15 to T', 'Thanks, Dana'])
  })
  it('writes possessives correctly and keeps the safety line in invites', () => {
    expect(poss('Bluefin Home Goods')).toBe('Bluefin Home Goods’')
    expect(poss('Summit National')).toBe('Summit National’s')
    expect(inviteMail(SEED[0]).body.join(' ')).toMatch(/never ask for a password/)
  })
})
