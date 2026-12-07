import { defineConfig } from 'astro/config'
// The preview tool hands the dev server a free port through PORT; 4321 is only the fallback.
export default defineConfig({ devToolbar: { enabled: false }, server: { port: Number(process.env.PORT) || 4321 } })
