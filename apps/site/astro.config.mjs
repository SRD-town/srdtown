// dev.kith.town: a static Astro build of the Kith.town showcase, served as assets by a
// script-less Cloudflare Worker (wrangler.jsonc). Every element on it is
// @kithtown/ui, server-rendered by its Astro wrapper and themed by Sage.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { withBaseline } from '@kithtown/astro/headers'
import { previewRenderer } from '@kithtown/astro/og'
import { defineConfig } from 'astro/config'
import { draw, fonts, OG_PATH, TAGLINE } from './src/og.ts'

// src/data/packages.ts reads the workspace from here, wherever Astro starts.
process.env.KITHTOWN_ROOT = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  site: 'https://dev.kith.town',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    {
      // The Kith.town baseline response headers in front of public/_headers.
      // Not the kithtown() integration: this showcase is no game site.
      name: 'baseline-headers',
      hooks: {
        'astro:build:done': async ({ dir }) => {
          const path = fileURLToPath(new URL('_headers', dir))
          const own = await readFile(path, 'utf8').catch(() => '')
          await writeFile(path, withBaseline(own))
        }
      }
    },
    {
      // The link preview image, drawn ahead by the kit's renderer (src/og.ts).
      name: 'link-preview',
      hooks: {
        'astro:build:done': async ({ dir }) => {
          const file = new URL(`.${OG_PATH}`, dir)
          await mkdir(new URL('.', file), { recursive: true })
          await writeFile(file, await previewRenderer({ fonts, draw })(TAGLINE))
        }
      }
    }
  ]
})
