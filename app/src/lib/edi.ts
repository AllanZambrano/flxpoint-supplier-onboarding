/** Reads an X12 846 the way Flxpoint's parser does and lists what it would reject, in plain English.
 *  Rules come from research/flxpoint-docs.md (EDI/docs/846, envelope, errors). */

export interface EdiIssue { line: number; code: string; level: 'error' | 'warn'; title: string; fix: string }
export interface EdiItem { sku: string; upc: string; title: string; cost: number | null; qty: number | null }
export interface Edi846 { sender: string; receiver: string; version: string; testMode: boolean; items: EdiItem[]; issues: EdiIssue[]; lines: string[] }

const LOOP = ['LIN', 'PID', 'CTP', 'QTY']

export function read846(text: string): Edi846 {
  const lines = text.split('~').map((s) => s.trim()).filter(Boolean)
  const seg = (l: string) => l.split('*')
  const issues: EdiIssue[] = []
  const items: EdiItem[] = []
  const isa = seg(lines.find((l) => l.startsWith('ISA')) ?? '')
  const gs = seg(lines.find((l) => l.startsWith('GS')) ?? '')
  const add = (line: number, code: string, level: EdiIssue['level'], title: string, fix: string) => issues.push({ line, code, level, title, fix })

  if (isa.length < 16) add(1, 'ENV-ISA', 'error', 'The file doesn’t start with a full ISA envelope.', 'Start the file with a standard 16-field ISA segment.')
  else {
    if (isa[6].length !== 15 || isa[8].length !== 15) add(1, 'ENV-ISA06', 'error', 'Sender or receiver ID isn’t exactly 15 characters.', 'Pad ISA06 and ISA08 with spaces to 15 characters.')
    if (isa[8].trim() !== 'FLXPOINT') add(1, 'ENV-ISA08', 'error', `The file is addressed to “${isa[8].trim()}”, not FLXPOINT.`, 'Set the receiver ID (ISA08) to FLXPOINT.')
    if (isa[15] === 'P') add(1, 'ENV-ISA15', 'warn', 'The file is marked as production (P) while you’re still testing.', 'Send test files with ISA15 = T until Coastline switches you live, so test data doesn’t change real stock.')
  }
  if (gs[8] && !/^004010/.test(gs[8])) add(2, 'ENV-GS08', 'error', `Version ${gs[8]} isn’t supported.`, 'Use version 004010 (or 004010VICS) in GS08.')

  let item: EdiItem | null = null
  let loopAt = -1
  lines.forEach((l, i) => {
    const s = seg(l)
    const n = i + 1
    if (s[0] === 'SE') { if (item && item.qty == null) add(loopAt, 'FLX-846-006', 'error', `Item ${item.sku} has no quantity line.`, 'Add one QTY*33*<units>*EA line after each item.'); item = null }
    if (s[0] === 'BIA' && s[2] !== 'MM') add(n, 'FLX-846-BIA', 'warn', `BIA02 is “${s[2]}”; Flxpoint expects “MM”.`, 'Set BIA02 to MM. Flxpoint’s 846 guide asks for MM; other partners may accept DD.')
    if (s[0] === 'LIN') {
      if (item && item.qty == null) add(loopAt, 'FLX-846-006', 'error', `Item ${item.sku} has no quantity line.`, 'Add one QTY*33*<units>*EA line after each item.')
      const id = (q: string) => { const k = s.indexOf(q); return k > 0 ? s[k + 1] : '' }
      item = { sku: id('SK'), upc: id('UP'), title: '', cost: null, qty: null }
      items.push(item)
      loopAt = n
    } else if (s[0] === 'PID' && item) {
      if (s[1] !== 'F') add(n, 'FLX-846-007', 'error', 'A product name line (PID) isn’t marked free-form.', 'Set PID01 to F.')
      item.title = s[5] ?? ''
    } else if (s[0] === 'CTP' && item) item.cost = Number(s[3]) || null
    else if (s[0] === 'QTY' && item) {
      if (s[1] !== '33') add(n, 'FLX-846-QTY', 'error', `Quantity qualifier is ${s[1]}, not 33.`, 'Use QTY*33 for units available.')
      item.qty = Number.isInteger(Number(s[2])) ? Number(s[2]) : null
    } else if (s[0] === 'CTT') add(n, 'FLX-846-005', 'error', 'The file has a CTT totals line, which Flxpoint rejects in an 846.', 'Remove the CTT line before SE. This is Flxpoint’s rule, not X12’s: the standard allows CTT in an 846, but Flxpoint’s parser rejects it.')
    else if (item && !LOOP.includes(s[0]) && !['SE', 'GE', 'IEA'].includes(s[0]))
      add(n, 'FLX-846-008', 'error', `Line ${n} (${s[0]}) sits inside the item list, and Flxpoint doesn’t read it, so the whole file is rejected.`, `Remove the ${s[0]} line under ${item.sku}. Restock dates can go in your product file instead.`)
  })
  const last = item as EdiItem | null // set inside forEach; TS can't see that
  if (last && last.qty == null) add(loopAt, 'FLX-846-006', 'error', `Item ${last.sku} has no quantity line.`, 'Add one QTY*33*<units>*EA line after each item.')

  return { sender: (isa[6] ?? '').trim(), receiver: (isa[8] ?? '').trim(), version: gs[8] ?? '', testMode: isa[15] === 'T', items, issues, lines }
}

/** Pads an interchange ID to the 15 characters ISA06/ISA08 require. */
export const pad15 = (id: string) => id.toUpperCase().slice(0, 15).padEnd(15, ' ')

/**
 * Clean-up rules: small named changes Coastline applies to every file from one supplier before Flxpoint's checks read it.
 * Each fixes one read846 code and has exactly one right answer. `apply` gets a segment split on "*" and whether read846
 * flagged that line with the rule's code; it returns the segment (changed or not), or null to remove the line.
 */
export interface Cleanup { id: string; code: string; label: string; todo: string; short: string; drops?: boolean; ask: boolean; apply: (s: string[], flagged: boolean) => string[] | null }
/** Envelope and header lines a rule must never remove, whatever read846 says. */
const STRUCTURE = ['ISA', 'GS', 'ST', 'BIA', 'SE', 'GE', 'IEA']
const SEG_DATA: Record<string, string> = { DTM: 'restock dates' }
/** What the removed lines held, in plain words, e.g. "restock dates" or "REF lines". */
export const droppedData = (segs: string[]) => [...new Set(segs.map((s) => SEG_DATA[s] ?? `${s} lines`))].join(', ')
export type Applied = { id: string; line: number; seg: string }
const set = (s: string[], i: number, v: string) => { const c = [...s]; c[i] = v; return c }
export const CLEANUPS: Cleanup[] = [
  { id: 'ctt', code: 'FLX-846-005', label: 'CTT totals line', todo: 'Remove the CTT totals line', short: 'CTT line', ask: false, apply: (s, f) => (f ? null : s) },
  { id: 'unread', code: 'FLX-846-008', label: 'Line Flxpoint doesn’t read', todo: 'Skip lines Flxpoint doesn’t read', short: 'lines Flxpoint doesn’t read', drops: true, ask: false, apply: (s, f) => (f && !STRUCTURE.includes(s[0]) ? null : s) },
  { id: 'testflag', code: 'ENV-ISA15', label: 'Production flag', todo: 'Treat files as test files until you take them live', short: 'test flag', ask: false, apply: (s) => (s[0] === 'ISA' && s[15] === 'P' ? set(s, 15, 'T') : s) },
  { id: 'bia', code: 'FLX-846-BIA', label: 'Report type DD', todo: 'Read the report type DD as MM', short: 'report type', ask: true, apply: (s) => (s[0] === 'BIA' && s[2] === 'DD' ? set(s, 2, 'MM') : s) },
]

/** True when a rule in `applied` already handles this issue (same check, same line of the original file). */
export const handled = (i: EdiIssue, applied: Applied[]) => applied.some((a) => a.line === i.line && CLEANUPS.find((r) => r.id === a.id)?.code === i.code)

/**
 * Applies the chosen rules, then recounts SE01. `applied` lists each change with its line in the ORIGINAL file.
 * With nothing to change the text comes back byte for byte. `env` also fixes sender ID and version (demo "corrected file").
 */
export function cleanFile(text: string, ruleIds: string[], env?: { sender: string; version: string }): { text: string; applied: Applied[] } {
  const r = read846(text)
  const flagged = new Set(r.issues.map((i) => `${i.code}:${i.line}`))
  const applied: Applied[] = []
  const lines: string[] = []
  r.lines.forEach((l, i) => {
    let s: string[] | null = l.split('*')
    for (const rule of CLEANUPS) {
      if (!s || !ruleIds.includes(rule.id)) continue
      const next = rule.apply(s, flagged.has(`${rule.code}:${i + 1}`))
      if (!next || next.join('*') !== s.join('*')) applied.push({ id: rule.id, line: i + 1, seg: s[0] })
      s = next
    }
    if (s && env) {
      if (s[0] === 'ISA') s = set(set(set(s, 6, pad15(env.sender)), 8, pad15('FLXPOINT')), 15, 'T')
      if (s[0] === 'GS') s = set(set(s, 2, env.sender.toUpperCase()), 8, env.version)
    }
    if (s) lines.push(s.join('*'))
  })
  if (!applied.length && !env) return { text, applied }
  const st = lines.findIndex((l) => l.startsWith('ST*'))
  const se = lines.findIndex((l) => l.startsWith('SE*'))
  if (st >= 0 && se > st) lines[se] = set(lines[se].split('*'), 1, String(se - st + 1)).join('*')
  return { text: lines.join('~\n') + '~\n', applied }
}

/** What the supplier's EDI team would send after fixing everything read846 flagged (demo "corrected file"): every rule plus the sender ID and version. */
export const fix846 = (text: string, sender: string, version = '004010VICS') => cleanFile(text, CLEANUPS.map((r) => r.id), { sender, version }).text

/** The test purchase order Flxpoint drops in /out for the supplier to answer. */
export function test850(sender: string, sku: string, upc: string, cost: number) {
  return [
    `ISA*00*          *00*          *ZZ*FLXPOINT       *ZZ*${pad15(sender)}*261204*0900*U*00401*000000101*0*T*>`,
    `GS*PO*FLXPOINT*${sender.toUpperCase()}*20261204*0900*101*X*004010VICS`,
    'ST*850*0001',
    'BEG*00*DS*CL-TEST-850-001**20261204',
    'N1*ST*Test Shopper',
    'N3*100 Harbor Way',
    'N4*Portland*ME*04101*US',
    `PO1*1*1*EA*${cost.toFixed(2)}**SK*${sku}*UP*${upc}`,
    'CTT*1',
    'SE*8*0001',
    'GE*1*101',
    'IEA*1*000000101',
  ].join('~\n') + '~'
}
