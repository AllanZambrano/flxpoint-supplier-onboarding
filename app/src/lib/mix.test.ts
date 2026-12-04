import { describe, expect, it } from 'vitest'
import { blocked, connections, settle, type Mix } from './mix'

const m: Mix = { catalog: 'files', stock: 'api', orders: 'files', tracking: 'files' }

describe('mix rules', () => {
  it('blocks EDI for the catalog and Shopify stock without a Shopify catalog', () => {
    expect(blocked('catalog', 'edi', m)).toMatch(/846/)
    expect(blocked('stock', 'shopify', m)).toBeTruthy()
    expect(blocked('stock', 'edi', m)).toBe('')
  })
  it('only lets orders use a connection that is set up, and tracking follow orders', () => {
    expect(blocked('orders', 'api', m)).toBe('')
    expect(blocked('orders', 'edi', m)).toBeTruthy()
    expect(blocked('tracking', 'api', m)).toBeTruthy()
    expect(blocked('tracking', 'api', { ...m, orders: 'api' })).toBe('')
  })
  it('allows the brief’s example: stock by API, tracking by an emailed file', () => {
    const brief: Mix = { catalog: 'api', stock: 'api', orders: 'api', tracking: 'email' }
    expect((['catalog', 'stock', 'orders', 'tracking'] as const).map((j) => blocked(j, brief[j], brief))).toEqual(['', '', '', ''])
    expect(connections(brief)).toEqual(['api'])
  })
  it('settles jobs that a change made invalid, and lists each connection once', () => {
    const s = settle({ catalog: 'files', stock: 'edi', orders: 'api', tracking: 'api' })
    expect(s.orders).toBe('files')
    expect(s.tracking).toBe('files')
    expect(connections({ catalog: 'shopify', stock: 'shopify', orders: 'email', tracking: 'web' })).toEqual(['shopify'])
    expect(connections(m)).toEqual(['files', 'api'])
  })
})
