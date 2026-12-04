import type { PathKey } from './data'

/** How one job connects. Email and web only exist for orders and tracking. */
export type Way = Exclude<PathKey, 'mixed'> | 'email' | 'web'
export interface Mix { catalog: Way; stock: Way; orders: Way; tracking: Way }
export type JobKey = keyof Mix

export const WAY_LABEL: Record<Way, string> = { shopify: 'Shopify', files: 'File', api: 'API', edi: 'EDI', email: 'Email', web: 'Web page' }
/** Where a supplier emails tracking files; only mail from their registered contacts is read. */
export const trackingInbox = (supplierId: string) => `tracking+${supplierId}@coastline-example.com`
const CONNECT: Way[] = ['shopify', 'files', 'api', 'edi']
/** The ways each job can use at all. Email and web are only for orders and tracking. */
export const WAYS: Record<JobKey, Way[]> = { catalog: CONNECT, stock: CONNECT, orders: [...CONNECT, 'email'], tracking: [...CONNECT, 'email', 'web'] }
export const AUTO = (w: Way) => w === 'shopify' || w === 'api' || w === 'edi'

/** A single-method setup is a mix where every job uses that method. */
export const mixOf = (path: PathKey): Mix => {
  const w: Way = path === 'mixed' ? 'files' : path
  return { catalog: w, stock: w, orders: w, tracking: w }
}

/** Why a way can't be picked for a job, given the jobs above it; '' when it can. */
export function blocked(job: JobKey, way: Way, m: Mix): string {
  if (job === 'catalog' && way === 'edi') return 'An EDI 846 carries only item IDs and quantities, so product names and prices need a file, Shopify or the API.'
  if (job === 'stock' && way === 'shopify' && m.catalog !== 'shopify') return 'Stock from Shopify only works when the catalog comes from Shopify too.'
  if (job === 'stock' && way === 'files' && m.catalog !== 'files') return 'A stock file works with a catalog file. For faster stock, pick API or EDI.'
  if (job === 'orders' && AUTO(way) && way !== m.catalog && way !== m.stock) return `Orders can go by ${WAY_LABEL[way]} only if your products or stock connect that way.`
  if (job === 'tracking' && AUTO(way) && way !== m.orders) return `Tracking comes back by ${WAY_LABEL[way]} only when orders go out that way, so the shipment can point at the order.`
  return ''
}

/** After a change, move any job whose way is no longer allowed to the first one that is. */
export function settle(m: Mix): Mix {
  const out = { ...m }
  for (const job of ['catalog', 'stock', 'orders', 'tracking'] as JobKey[]) {
    if (blocked(job, out[job], out)) out[job] = WAYS[job].find((w) => !blocked(job, w, out))!
  }
  return out
}

/** The connections to set up, in order: catalog first, then stock if it's a different one. Orders and tracking ride on these. */
export const connections = (m: Mix): ('shopify' | 'files' | 'api' | 'edi')[] =>
  [...new Set([m.catalog, m.stock].filter((w): w is 'shopify' | 'files' | 'api' | 'edi' => w !== 'email' && w !== 'web'))]

/** "Mixed (File + API)" for the retailer's tables; the plain method name otherwise. */
export const connectionLabel = (short: string, m?: Mix) =>
  m ? `${short} (${[...new Set([m.catalog, m.stock, m.orders, m.tracking])].map((w) => WAY_LABEL[w]).join(' + ')})` : short
