// Cloudflare Pages Function: POST /api/diagnose. Set ANTHROPIC_API_KEY as a secret in the Pages project.
import { handle } from '../../server/diagnose.ts'

export const onRequestPost = ({ request, env }: { request: Request; env: { ANTHROPIC_API_KEY?: string } }) => handle(request, env.ANTHROPIC_API_KEY)
