import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The site version shown next to errors in Review → Errors: the first 7 letters of the
// Cloudflare build's commit, or "local" for a build made on a computer.
const version = (process.env.CF_PAGES_COMMIT_SHA || 'local').slice(0, 7)

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
})
