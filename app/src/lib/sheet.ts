/** Google Sheets links: shared by the page and the /api/sheet reader. */

/** The sheet id and tab from a Google Sheets link, or null if it isn't one. */
export function parseSheetLink(url: string): { id: string; gid: string | null } | null {
  // Also accepts links copied while signed in to several Google accounts (/spreadsheets/u/1/d/…).
  const m = /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/(?!e\/)([\w-]{20,})(?:[/?#].*)?$/.exec(url.trim())
  if (!m) return null
  const gid = /[#&?]gid=(\d{1,12})\b/.exec(url)?.[1] ?? null
  return { id: m[1], gid }
}

/** Flxpoint reads a sheet through this export link (help.flxpoint.com, CSV/XLSX file as a source). Built from the id only, never from the raw link. */
export const exportUrl = (id: string, gid: string | null) => `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ''}`

/** The demo sheet is the bundled Ridgeline sample, so the demo works without Google. */
export const DEMO_SHEET = 'https://docs.google.com/spreadsheets/d/1Rdg3LnQx7vKp2WmZ8tYc4HsJ0aEfB9uNqX5oLiT6wPk/edit#gid=0'
export const DEMO_SHEET_FILE = 'ridgeline-distribution_inventory-feed_missing-skus.csv'
export const MAX_SHEET_BYTES = 2_000_000
