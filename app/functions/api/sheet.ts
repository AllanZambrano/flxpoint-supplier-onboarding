// Cloudflare Pages Function: POST /api/sheet. Reads a public Google Sheet as CSV; no AI.
import { handle } from '../../server/sheet.ts'

export const onRequestPost = ({ request }: { request: Request }) => handle(request)
