import Anthropic from '@anthropic-ai/sdk'

/** Haiku: cheap and fast, plenty for reading tables and drafting short emails. */
export const MODEL = 'claude-haiku-5-5'

/** Same answers for every AI endpoint, so the UI can fall back the same way. */
export function errorResponse(e: unknown): Response {
  if (e instanceof Anthropic.AuthenticationError || (e instanceof Error && /api[ _]?key|credentials|authentication method/i.test(e.message))) return Response.json({ error: 'AI is not connected' }, { status: 503 })
  if (e instanceof Anthropic.RateLimitError) return Response.json({ error: 'Busy, try again in a minute' }, { status: 429 })
  if (e instanceof Anthropic.APIError) return Response.json({ error: `AI error ${e.status}` }, { status: 502 })
  console.error(e) // details stay in the logs; the supplier gets a plain message
  return Response.json({ error: 'Something went wrong on our side. Try again in a minute.' }, { status: 500 })
}
