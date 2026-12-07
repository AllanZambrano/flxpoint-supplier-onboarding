// Cloudflare Pages Function: POST /api/help. Uses the same ANTHROPIC_API_KEY secret as the other AI routes.
import { handle } from '../../server/help.ts'

export const onRequestPost = ({ request, env }: { request: Request; env: { ANTHROPIC_API_KEY?: string } }) => handle(request, env.ANTHROPIC_API_KEY)
