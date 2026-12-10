// Builds CourtLink. Run by `npm run build`, on a computer and on Cloudflare Pages.
//
// CourtLink moved from courtlink-e49.pages.dev to courtlinkapp.pages.dev. Both addresses are Cloudflare
// Pages projects that build this same repository. On a project whose address is retired, this doesn't
// build the app: it publishes one tiny program that forwards every request to the same page on the
// current address. Old links, emails already sent and saved bookmarks keep working.
//
// Cloudflare tells the build which address it is building for in CF_PAGES_URL. If that is missing or
// isn't a retired address, the app is built as normal, so a wrong guess can never take the site down.

import { execSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const CURRENT_HOST = 'courtlinkapp.pages.dev'
export const RETIRED_HOSTS = ['courtlink-e49.pages.dev', 'courtlink-5v0.pages.dev']

// True for a retired address and for the per-version addresses Cloudflare makes under it
// (for example 1a2b3c4d.courtlink-e49.pages.dev).
export function isRetired(deployUrl) {
  let host = ''
  try {
    host = new URL(deployUrl).hostname.toLowerCase()
  } catch {
    return false
  }
  return RETIRED_HOSTS.some((old) => host === old || host.endsWith('.' + old))
}

// The program published on a retired address. Path and query are kept. The part after # never reaches
// a server; browsers carry it across the forward by themselves, which the parent approval links rely on.
export const FORWARDER = `export default {
  fetch(request) {
    const from = new URL(request.url)
    return Response.redirect('https://${CURRENT_HOST}' + from.pathname + from.search, 301)
  },
}
`

// Shown only if the forwarder can't run. It sends the browser on, keeping the path, query and # part.
const FALLBACK_PAGE = `<!doctype html>
<meta charset="utf-8">
<title>CourtLink has moved</title>
<meta name="robots" content="noindex">
<script>location.replace('https://${CURRENT_HOST}' + location.pathname + location.search + location.hash)</script>
<p>CourtLink has moved to <a href="https://${CURRENT_HOST}/">${CURRENT_HOST}</a>.</p>
`

function main() {
  if (process.env.CF_PAGES === '1' && isRetired(process.env.CF_PAGES_URL || '')) {
    console.log(`Retired address (${process.env.CF_PAGES_URL}): publishing a forward to ${CURRENT_HOST}.`)
    rmSync('dist', { recursive: true, force: true })
    mkdirSync('dist')
    writeFileSync('dist/_worker.js', FORWARDER)
    writeFileSync('dist/index.html', FALLBACK_PAGE)
    return
  }
  execSync('npx vite build', { stdio: 'inherit' })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
