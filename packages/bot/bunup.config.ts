import { defineConfig } from 'bunup'

export default defineConfig({
  entry: ['src/index.ts', 'src/stop-sign.ts', 'src/credit.ts', 'src/components.ts', 'src/relay.ts'],
  sourceBase: './src',
  format: ['esm'],
  dts: true,
  minify: false,
  sourcemap: 'external',
  target: 'node',
  clean: true
})
