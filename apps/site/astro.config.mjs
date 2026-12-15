// dev.kith.town: a static Astro build of the Kith.town showcase, served as assets by a
// script-less Cloudflare Worker (wrangler.jsonc). Every element on it is
// @kithtown/ui, server-rendered by its Astro wrapper and themed by Sage.
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'

// src/data/packages.ts reads the workspace from here, wherever Astro starts.
process.env.KITHTOWN_ROOT = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  site: 'https://dev.kith.town',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' }
})
