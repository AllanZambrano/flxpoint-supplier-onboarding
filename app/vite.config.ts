import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** Serves POST /api/diagnose in dev with the same handler the Pages Function uses. Key from app/.env.local (ANTHROPIC_API_KEY). */
function api(): Plugin {
  return {
    name: 'local-api',
    configureServer(server) {
      const key = loadEnv('development', process.cwd(), '').ANTHROPIC_API_KEY
      server.middlewares.use('/api/diagnose', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; return res.end() }
        const chunks: Buffer[] = []
        for await (const c of req) chunks.push(c as Buffer)
        const { handle } = await server.ssrLoadModule('/server/diagnose.ts')
        const out: Response = await handle(new Request('http://local/api/diagnose', { method: 'POST', body: Buffer.concat(chunks) }), key)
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
