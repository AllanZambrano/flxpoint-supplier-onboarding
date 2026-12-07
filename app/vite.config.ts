import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** Serves the /api routes in dev with the same handlers the Pages Functions use. Key from app/.env.local (ANTHROPIC_API_KEY). */
const ROUTES = { '/api/diagnose': '/server/diagnose.ts', '/api/price-list': '/server/price-list.ts', '/api/columns': '/server/columns.ts', '/api/fill': '/server/fill.ts', '/api/sheet': '/server/sheet.ts', '/api/help': '/server/help.ts' }

function api(): Plugin {
  return {
    name: 'local-api',
    configureServer(server) {
      for (const [route, file] of Object.entries(ROUTES)) server.middlewares.use(route, async (req, res) => {
        const key = loadEnv('development', process.cwd(), '').ANTHROPIC_API_KEY // read per request, so a newly saved key works without a restart
        if (req.method !== 'POST') { res.statusCode = 405; return res.end() }
        const chunks: Buffer[] = []
        for await (const c of req) chunks.push(c as Buffer)
        const { handle } = await server.ssrLoadModule(file)
        const out: Response = await handle(new Request(`http://local${route}`, { method: 'POST', body: Buffer.concat(chunks) }), key)
        res.statusCode = out.status
        res.setHeader('content-type', 'application/json')
        res.end(await out.text())
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), api()],
})
