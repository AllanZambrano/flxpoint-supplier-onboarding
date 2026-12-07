import { describe, expect, it } from 'vitest'
import { sheetId, testConnection } from '../Files'

const ok = { host: 'sftp.ridgeline-example.com', port: '22', user: 'coastline_feed', pass: 'Rl-9fQ2!vx77', folder: '/exports/coastline' }

describe('SFTP connection test', () => {
  it('passes only with the right details', () => {
    expect(testConnection(ok, 'ridgeline-example.com').ok).toBe(true)
  })
  it('fails like a real server on a wrong host, port or password', () => {
    const why = (s: Partial<typeof ok>) => { const r = testConnection({ ...ok, ...s }, 'ridgeline-example.com'); return r.ok ? '' : r.why }
    expect(why({ host: 'sftp.ridgeline-exmaple.com' })).toMatch(/couldn't reach/)
    expect(why({ port: '21' })).toMatch(/plain FTP/)
    expect(why({ port: '2222' })).toMatch(/Nothing answered on port 2222/)
    expect(why({ pass: 'wrong-fake-pass' })).toMatch(/turned down/)
  })
})

it('accepts only Google Sheets links', () => {
  expect(sheetId('https://docs.google.com/spreadsheets/d/1Rdg3LnQx7vKp2WmZ8tYc4HsJ0aEfB9uNqX5oLiT6wPk/edit#gid=0')).toBe('1Rdg3LnQx7vKp2WmZ8tYc4HsJ0aEfB9uNqX5oLiT6wPk')
  expect(sheetId('https://docs.google.com/document/d/1Rdg3LnQx7vKp2WmZ8tYc4HsJ0aEfB9uNqX5oLiT6wPk/edit')).toBeNull()
  expect(sheetId('https://evil.example/docs.google.com/spreadsheets/d/1Rdg3LnQx7vKp2WmZ8tYc4HsJ0aEfB9uNqX5oLiT6wPk')).toBeNull()
})
