import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { readChangelog } from '@kithtown/astro/changelog'
import type { Plugin } from 'vite'

/**
 * What's new (`/changelog`): Kith's `feat`, `fix` and `perf` squash titles on
 * main, a day at a time, read from git at build and shipped as
 * `/changelog.json` (the deploy checks out the whole history for it).
 */
function changelog(): Plugin {
  const read = () =>
    JSON.stringify(
      readChangelog(fileURLToPath(new URL('.', import.meta.url)), {
        scopes: ['kith'],
        repo: 'https://github.com/kith-town/kith-town'
      }).slice(0, 60)
    )
  return {
    name: 'kith-changelog',
    configureServer(server) {
      server.middlewares.use('/changelog.json', (_req, res) => {
        res.setHeader('content-type', 'application/json')
        res.end(read())
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'changelog.json', source: read() })
    }
  }
}

/**
 * The site is the Worker's static assets, so it builds into the folder
 * wrangler.jsonc points `assets.directory` at.
 *
 * `publicDir` is the repo's existing `public/`: the old organiser console and
 * the privacy page are copied through untouched, so `/console` and `/privacy`
 * keep working while their pages are ported.
 *
 * In dev, Vite serves the app and hands everything the Worker answers to
 * `wrangler dev` on its default port.
 */
const worker = 'http://127.0.0.1:8787'

export default defineConfig({
  plugins: [react(), changelog()],
  publicDir: '../public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // The site, and the campaign card other sites embed (embed.html, src/http/embed.ts).
    rollupOptions: { input: { main: 'index.html', embed: 'embed.html' } }
  },
  server: {
    proxy: {
      '/api': worker,
      '/console/login': worker,
      '/console/callback': worker,
      '/console/logout': worker,
      '/console/me': worker,
      '/ics': worker,
      '/privacy': worker,
      '^/embed/': worker,
      '^/games/[^/]+/manifest\\.webmanifest$': worker,
      '^/media/[^/]+/icon/': worker
    }
  }
})
