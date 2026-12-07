import { exportUrl, MAX_SHEET_BYTES, parseSheetLink } from '../src/lib/sheet.ts'

const NOT_SHARED = 'We can’t open that sheet. In Google Sheets, click Share, set General access to “Anyone with the link”, and try again.'

/** Reads the body up to the cap, so a huge sheet can't fill the worker's memory. */
async function readCapped(res: Response): Promise<string | null> {
  const reader = res.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_SHEET_BYTES) { await reader.cancel(); return null }
    chunks.push(value)
  }
  const all = new Uint8Array(size)
  let at = 0
  for (const c of chunks) { all.set(c, at); at += c.byteLength }
  return new TextDecoder().decode(all)
}

/** POST { link } → { csv }. Only reads public Google Sheets, through the export link built from the sheet id. `get` is swappable for tests. */
export async function handle(req: Request, _key?: string, get: typeof fetch = fetch): Promise<Response> {
  const input = (await req.json().catch(() => null)) as { link?: unknown } | null
  const link = typeof input?.link === 'string' && input.link.length < 2000 ? parseSheetLink(input.link) : null
  if (!link) return Response.json({ error: 'That isn’t a Google Sheets link. Copy the address from the top of the browser while the sheet is open; it starts with https://docs.google.com/spreadsheets/.' }, { status: 400 })
  try {
    const res = await get(exportUrl(link.id, link.gid), { redirect: 'follow', signal: AbortSignal.timeout(10_000) })
    // A sheet that isn't shared answers with a Google sign-in page, not a CSV.
    if (!res.ok || !/text\/csv/i.test(res.headers.get('content-type') ?? '')) return Response.json({ error: NOT_SHARED }, { status: 403 })
    const csv = await readCapped(res)
    if (csv === null) return Response.json({ error: 'That sheet is too big to read at once (over 2 MB). Keep just the products for Coastline on the first tab.' }, { status: 413 })
    return Response.json({ csv })
  } catch {
    return Response.json({ error: 'Google didn’t answer in time. Try again in a minute.' }, { status: 504 })
  }
}
