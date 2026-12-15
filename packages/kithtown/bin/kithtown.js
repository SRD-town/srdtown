#!/usr/bin/env node
// `kithtown gates …` runs @kithtown/gates' kithtown-gates; `kithtown rules …` runs @kithtown/rules' kithtown-rules.
import { run } from './run.js'

const tools = { gates: '@kithtown/gates', rules: '@kithtown/rules' }
const [tool, ...rest] = process.argv.slice(2)
const block = tool !== undefined && Object.hasOwn(tools, tool) ? tools[tool] : undefined
if (block === undefined) {
  console.error(`Usage: kithtown <${Object.keys(tools).join('|')}> [arguments]`)
  process.exit(tool === undefined || tool === '--help' || tool === '-h' ? 0 : 1)
}
process.argv = [process.argv[0] ?? 'node', process.argv[1] ?? 'kithtown', ...rest]
await run(block)
