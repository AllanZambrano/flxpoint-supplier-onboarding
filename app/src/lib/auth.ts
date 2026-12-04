/**
 * Test sign-in for the prototype. Every account uses the same demo credentials.
 * shortcut: checked in the browser only, so it is a demo gate, not security. A real build signs in on the
 * server, and suppliers would get single-use magic links instead of passwords.
 */
export const DEMO_USER = 'allan-test'
export const DEMO_PASS = 'test1234'

export type Session = { role: 'coastline'; name: string } | { role: 'supplier'; name: string; supplierId: string }

const KEY = 'coastline-session'

export function loadSession(): Session | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}
export function saveSession(s: Session | null) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s))
  else localStorage.removeItem(KEY)
}
export const checkLogin = (user: string, pass: string) => user.trim().toLowerCase() === DEMO_USER && pass === DEMO_PASS
