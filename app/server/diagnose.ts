import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'

/** What the dashboard sends: one supplier's state and the problems found in their files and jobs. */
export interface DiagnoseInput {
  supplier: string
  contact: string
  waitingOn: string
  stage: string
  method: string
  lastActivity: string
  requirements: string
  issues: { level: string; title: string; fix: string; code?: string; line?: number }[]
}

const Diagnosis = z.object({
  summary: z.string().describe('2-3 plain sentences for Dana, the retailer ops manager: what is wrong and why it matters.'),
  next_step: z.string().describe('The single most useful thing Dana should do now.'),
  message_subject: z.string(),
  message_body: z.string().describe('A short, friendly email to the person the step is waiting on. List each exact fix. Under 150 words. Sign off as Dana, Coastline Living.'),
})
export type Diagnosis = z.infer<typeof Diagnosis>

const SYSTEM = `You help a retailer's ops team (Coastline Living) get suppliers connected through Flxpoint.
Explain problems in plain language a non-technical manager understands, then draft a message to the supplier that fixes them in one go, so there is no back-and-forth.
Keep technical codes (EDI segment names, error codes) only in the supplier message, and only where the supplier's team needs them. Never invent problems that are not in the input.`

export async function diagnose(input: DiagnoseInput, apiKey?: string): Promise<Diagnosis> {
  const client = new Anthropic(apiKey ? { apiKey } : {})
  const res = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default', // if a safety classifier declines, the API retries on a fallback model in the same call
    system: SYSTEM,
    output_config: { effort: 'low', format: betaZodOutputFormat(Diagnosis) },
    messages: [{ role: 'user', content: JSON.stringify(input, null, 2) }],
  })
  if (res.stop_reason === 'refusal' || !res.parsed_output) throw new Error(`No diagnosis (${res.stop_reason})`)
  return res.parsed_output
}

/** Shared HTTP handler for the Pages Function and the Vite dev server. */
export async function handle(req: Request, apiKey?: string): Promise<Response> {
  try {
    const input = (await req.json()) as DiagnoseInput
    if (!input?.supplier || !Array.isArray(input.issues) || input.issues.length > 50) return Response.json({ error: 'Bad request' }, { status: 400 })
    return Response.json(await diagnose(input, apiKey))
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || (e instanceof Error && /api key|credentials/i.test(e.message))) return Response.json({ error: 'AI is not connected' }, { status: 503 })
    if (e instanceof Anthropic.RateLimitError) return Response.json({ error: 'Busy, try again in a minute' }, { status: 429 })
    if (e instanceof Anthropic.APIError) return Response.json({ error: `AI error ${e.status}` }, { status: 502 })
    return Response.json({ error: e instanceof Error ? e.message : 'Unknown error' }, { status: 500 })
  }
}
