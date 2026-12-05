// Cloudflare Pages Function: POST /api/columns. Uses the same ANTHROPIC_API_KEY secret as the other AI routes.
import { handle } from '../../server/columns.ts'

export const onRequestPost = ({ request, env }: { request: Request; env: { ANTHROPIC_API_KEY?: string } }) => handle(request, env.ANTHROPIC_API_KEY)
