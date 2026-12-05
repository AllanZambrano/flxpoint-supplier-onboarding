// Cloudflare Pages Function: POST /api/price-list. Uses the same ANTHROPIC_API_KEY secret as /api/diagnose.
import { handle } from '../../server/price-list.ts'

export const onRequestPost = ({ request, env }: { request: Request; env: { ANTHROPIC_API_KEY?: string } }) => handle(request, env.ANTHROPIC_API_KEY)
