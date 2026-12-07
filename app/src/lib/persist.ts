import { useEffect, useState } from 'react'

/** The demo is kept in this browser so a reload doesn't start it over. Reset demo clears it. */
// Bump the version when a saved shape changes, so an old browser starts fresh instead of crashing on stale data.
const PREFIX = 'coastline-demo:v1:'

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch { return fallback }
}

export function save(key: string, value: unknown) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)) } catch { /* storage full or blocked: the demo still works, it just won't survive a reload */ }
}

/** useState that's saved under `key`. */
export function usePersisted<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => load(key, initial))
  useEffect(() => save(key, value), [key, value])
  return [value, setValue] as const
}

export function clearDemo() {
  for (const k of Object.keys(localStorage)) if (k.startsWith('coastline-demo:')) localStorage.removeItem(k)
}
