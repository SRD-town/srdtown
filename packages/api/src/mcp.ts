/**
 * An SRD site's hosted connector: `/mcp`, a Model Context Protocol server
 * over Streamable HTTP that a Claude custom connector (or any MCP client)
 * points at. It answers from the site's own dataset API, so it can say only
 * what the site already publishes, and rolls with RANDSUM.
 *
 * Stateless, like api.randsum.dev/mcp: every tool is a function of its
 * arguments and the dataset, so no `Mcp-Session-Id` is issued and each POST
 * gets one JSON answer, never an SSE stream. That is what lets it run on a
 * Worker, where no two requests are sure to reach the same isolate.
 *
 * Tools:
 *   - `collections`: what the dataset holds, with counts.
 *   - `search`: entities whose name or text holds a term, best first.
 *   - `lookup`: one entity, whole, by collection and slug or name.
 *   - `rules`: the site's published rules text on a term (only the
 *     collections the site names as rules).
 *   - `roll`: dice notation, through `@randsum/roller`.
 *   - `roll_game`: the site's game roll, when the site hands one in.
 */

import { isDiceNotation, roll as rollNotation } from '@randsum/roller'

/** One entity, as the dataset API serves it. */
export type McpEntity = Readonly<Record<string, unknown>>

/** One collection of the site's dataset. */
export interface McpCollection {
  /** Its id in the dataset API: `chassis`. */
  readonly id: string
  readonly name: string
  readonly description?: string | undefined
  readonly items: readonly McpEntity[]
}

/** One game input, in `@randsum/games`' shape (`InputDeclaration`). */
export interface McpGameInput {
  readonly type: 'integer' | 'string' | 'boolean'
  readonly minimum?: number
  readonly maximum?: number
  readonly default?: string | number | boolean
  readonly enum?: readonly (string | number | boolean)[]
  readonly optional?: boolean
  readonly description?: string
}

/** The site's own game roll, from `@randsum/games/<game>`. */
export interface McpGame {
  /** Its `@randsum/games` shortcode: `salvageunion`. */
  readonly id: string
  readonly name: string
  readonly inputs: Readonly<Record<string, McpGameInput>>
  /** Rolls with the declared inputs; anything it returns is the answer. */
  roll(input: Readonly<Record<string, unknown>>): unknown
}

export interface SiteMcpOptions {
  /** The connector's name: `SalvageUnion.io`. */
  readonly name: string
  readonly version: string
  /** The site's origin, for links back: `https://lantern.example`. */
  readonly site: string
  /** What the dataset may be used for, in the site's words. */
  readonly licence: { readonly name: string; readonly url: string; readonly note?: string }
  /** The dataset, read when a tool first needs it (keep it cached). */
  dataset(): Promise<readonly McpCollection[]>
  /** The collections whose entries are rules text, for `rules`. */
  readonly rules?: readonly string[] | undefined
  /** The page for an entity, if it has one. */
  page?(collection: string, entity: McpEntity): string | undefined
  readonly game?: McpGame | undefined
  /** Extra guidance for the client, after the kit's own. */
  readonly instructions?: string | undefined
}

/** The MCP protocol versions this server speaks, newest first. */
export const MCP_PROTOCOL_VERSIONS: readonly string[] = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05'
]

/** Where a site serves its connector. */
export const MCP_PATH = '/mcp'

interface JsonRpcRequest {
  readonly jsonrpc: '2.0'
  readonly id?: string | number | null
  readonly method: string
  readonly params?: Readonly<Record<string, unknown>>
}

interface ToolResult {
  content: { type: 'text'; text: string }[]
  structuredContent?: Record<string, unknown>
  isError?: boolean
}

interface Tool {
  readonly name: string
  readonly title: string
  readonly description: string
  readonly inputSchema: Readonly<Record<string, unknown>>
  run(args: Readonly<Record<string, unknown>>): Promise<Record<string, unknown>>
}

/** A tool's refusal: the caller asked for something the tool cannot give. */
class ToolInputError extends Error {}

const SEARCH_LIMIT = 10
const SEARCH_MAX = 50
const SNIPPET = 160
const LOOKUP_BYTES = 24_000

/** Lower-case, accents off, runs of anything else to one space. */
function fold(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function entityName(entity: McpEntity): string {
  const name = entity.name ?? entity.title
  return typeof name === 'string' ? name : ''
}

function entitySlug(entity: McpEntity): string | undefined {
  for (const key of ['slug', 'id'] as const) {
    const value = entity[key]
    if (typeof value === 'string' && value !== '') return value
  }
  return undefined
}

/** Every string in an entity, depth first, keys left out. */
function texts(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value)
  else if (Array.isArray(value)) for (const v of value) texts(v, out)
  else if (value !== null && typeof value === 'object')
    for (const v of Object.values(value)) texts(v, out)
  return out
}

/** A slice of `text` around the first place `term` occurs. */
function snippet(text: string, term: string): string {
  const at = text.toLowerCase().indexOf(term.toLowerCase())
  const start = Math.max(0, Math.max(at, 0) - SNIPPET / 3)
  const end = Math.min(text.length, start + SNIPPET)
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`
}

interface Hit {
  readonly collection: McpCollection
  readonly entity: McpEntity
  readonly score: number
  readonly text: string | undefined
}

/**
 * Score an entity against a folded term: an exact name 100, a name that
 * starts with it 80, a name holding every word 60, other text holding every
 * word 20; 0 is no match.
 */
function score(entity: McpEntity, term: string): { score: number; text: string | undefined } {
  const name = fold(entityName(entity))
  const words = term.split(' ')
  if (name !== '') {
    if (name === term) return { score: 100, text: undefined }
    if (name.startsWith(term)) return { score: 80, text: undefined }
    if (words.every(w => name.includes(w))) return { score: 60, text: undefined }
  }
  for (const text of texts(entity)) {
    const folded = fold(text)
    if (words.every(w => folded.includes(w))) return { score: 20, text }
  }
  return { score: 0, text: undefined }
}

function stringArg(args: Readonly<Record<string, unknown>>, key: string): string {
  const value = args[key]
  if (typeof value !== 'string' || value.trim() === '')
    throw new ToolInputError(`"${key}" must be a non-empty string`)
  return value.trim()
}

function limitArg(args: Readonly<Record<string, unknown>>): number {
  const value = args.limit
  if (value === undefined) return SEARCH_LIMIT
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1)
    throw new ToolInputError('"limit" must be a whole number of 1 or more')
  return Math.min(value, SEARCH_MAX)
}

/** The JSON Schema of one game input. */
function inputSchema(input: McpGameInput): Record<string, unknown> {
  return {
    type: input.type,
    ...(input.description === undefined ? {} : { description: input.description }),
    ...(input.minimum === undefined ? {} : { minimum: input.minimum }),
    ...(input.maximum === undefined ? {} : { maximum: input.maximum }),
    ...(input.enum === undefined ? {} : { enum: [...input.enum] }),
    ...(input.default === undefined ? {} : { default: input.default })
  }
}

function tools(options: SiteMcpOptions): Tool[] {
  const rules = new Set(options.rules ?? [])
  const site = options.site.replace(/\/$/, '')

  async function collections(): Promise<readonly McpCollection[]> {
    return options.dataset()
  }

  function pageOf(collection: McpCollection, entity: McpEntity): string | undefined {
    const page = options.page?.(collection.id, entity)
    if (page === undefined) return undefined
    return page.startsWith('/') ? `${site}${page}` : page
  }

  function summary(hit: Hit, term: string): Record<string, unknown> {
    const slug = entitySlug(hit.entity)
    const page = pageOf(hit.collection, hit.entity)
    return {
      collection: hit.collection.id,
      name: entityName(hit.entity),
      ...(slug === undefined ? {} : { slug }),
      ...(hit.text === undefined ? {} : { match: snippet(hit.text, term) }),
      ...(page === undefined ? {} : { page })
    }
  }

  async function find(
    args: Readonly<Record<string, unknown>>,
    only: (c: McpCollection) => boolean
  ): Promise<{ term: string; hits: Hit[]; limit: number }> {
    const raw = stringArg(args, 'term')
    const term = fold(raw)
    if (term === '') throw new ToolInputError('"term" must hold a letter or a number')
    const limit = limitArg(args)
    const wanted = args.collection
    if (wanted !== undefined && typeof wanted !== 'string')
      throw new ToolInputError('"collection" must be a string')
    const all = (await collections()).filter(only)
    if (wanted !== undefined && !all.some(c => c.id === wanted))
      throw new ToolInputError(
        `No collection "${wanted}" here. Collections: ${all.map(c => c.id).join(', ')}`
      )
    const hits: Hit[] = []
    for (const collection of all) {
      if (wanted !== undefined && collection.id !== wanted) continue
      for (const entity of collection.items) {
        const s = score(entity, term)
        if (s.score > 0) hits.push({ collection, entity, score: s.score, text: s.text })
      }
    }
    hits.sort(
      (a, b) => b.score - a.score || entityName(a.entity).localeCompare(entityName(b.entity))
    )
    return { term: raw, hits, limit }
  }

  const termProps = {
    term: { type: 'string', description: 'What to look for: a name, a word or a phrase' },
    limit: {
      type: 'integer',
      minimum: 1,
      maximum: SEARCH_MAX,
      description: `How many matches to return (default ${SEARCH_LIMIT})`
    }
  }

  const list: Tool[] = [
    {
      name: 'collections',
      title: 'List collections',
      description: `What ${options.name}'s dataset holds: each collection's id, name and size. Start here to learn which ids "search" and "lookup" take.`,
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      run: async () => ({
        site,
        licence: options.licence,
        collections: (await collections()).map(c => ({
          id: c.id,
          name: c.name,
          ...(c.description === undefined ? {} : { description: c.description }),
          count: c.items.length,
          ...(rules.has(c.id) ? { rules: true } : {})
        }))
      })
    },
    {
      name: 'search',
      title: 'Search the dataset',
      description: `Find entities in ${options.name}'s dataset whose name or text holds a term, best match first. Returns names, slugs and a snippet; call "lookup" for an entity in full.`,
      inputSchema: {
        type: 'object',
        properties: {
          ...termProps,
          collection: {
            type: 'string',
            description: 'Only this collection (an id from "collections")'
          }
        },
        required: ['term'],
        additionalProperties: false
      },
      run: async args => {
        const { term, hits, limit } = await find(args, () => true)
        return { total: hits.length, results: hits.slice(0, limit).map(h => summary(h, term)) }
      }
    },
    {
      name: 'lookup',
      title: 'Look up an entity',
      description: `One entity from ${options.name}'s dataset in full, by its collection and its slug or exact name.`,
      inputSchema: {
        type: 'object',
        properties: {
          collection: { type: 'string', description: 'A collection id from "collections"' },
          slug: { type: 'string', description: "The entity's slug, or its name" }
        },
        required: ['collection', 'slug'],
        additionalProperties: false
      },
      run: async args => {
        const id = stringArg(args, 'collection')
        const key = stringArg(args, 'slug')
        const collection = (await collections()).find(c => c.id === id)
        if (collection === undefined) throw new ToolInputError(`No collection "${id}" here`)
        const folded = fold(key)
        const entity =
          collection.items.find(e => entitySlug(e) === key) ??
          collection.items.find(e => fold(entityName(e)) === folded)
        if (entity === undefined)
          throw new ToolInputError(`No "${key}" in ${id}. Try "search" with a part of its name.`)
        const page = pageOf(collection, entity)
        const body = JSON.stringify(entity)
        if (body.length > LOOKUP_BYTES)
          throw new ToolInputError(
            `"${key}" is too large to return whole (${body.length} bytes)${page === undefined ? '' : `; read it at ${page}`}`
          )
        return { collection: id, ...(page === undefined ? {} : { page }), entity }
      }
    }
  ]

  if (rules.size > 0)
    list.push({
      name: 'rules',
      title: 'Read the rules',
      description: `${options.name}'s published rules text on a term, in full, best match first. Covers only the rules the site publishes; quote it and cite the page it gives.`,
      inputSchema: {
        type: 'object',
        properties: { ...termProps },
        required: ['term'],
        additionalProperties: false
      },
      run: async args => {
        const { hits, limit } = await find({ ...args, limit: args.limit ?? 3 }, c =>
          rules.has(c.id)
        )
        return {
          total: hits.length,
          results: hits.slice(0, limit).map(h => {
            const page = pageOf(h.collection, h.entity)
            return {
              collection: h.collection.id,
              ...(page === undefined ? {} : { page }),
              entity: h.entity
            }
          })
        }
      }
    })

  list.push({
    name: 'roll',
    title: 'Roll dice',
    description:
      'Roll dice notation with RANDSUM: "1d20+5", "4d6L", "2d6". Notation: https://notation.randsum.dev/',
    inputSchema: {
      type: 'object',
      properties: { notation: { type: 'string', description: 'Dice notation' } },
      required: ['notation'],
      additionalProperties: false
    },
    run: async args => {
      const notation = stringArg(args, 'notation')
      if (!isDiceNotation(notation))
        throw new ToolInputError(`"${notation}" is not dice notation (try "2d6+1")`)
      const result = rollNotation(notation)
      return {
        notation,
        total: result.total,
        rolls: result.rolls.map(r => ({
          notation: r.notation,
          rolls: [...r.rolls],
          total: r.total
        }))
      }
    }
  })

  const game = options.game
  if (game !== undefined) {
    const required = Object.entries(game.inputs)
      .filter(([, input]) => input.default === undefined && input.optional !== true)
      .map(([key]) => key)
    list.push({
      name: 'roll_game',
      title: `Roll for ${game.name}`,
      description: `A ${game.name} roll by its rules, with RANDSUM (@randsum/games/${game.id}).`,
      inputSchema: {
        type: 'object',
        properties: Object.fromEntries(
          Object.entries(game.inputs).map(([key, input]) => [key, inputSchema(input)])
        ),
        ...(required.length === 0 ? {} : { required }),
        additionalProperties: false
      },
      run: async args => {
        const missing = required.find(key => args[key] === undefined)
        if (missing !== undefined) throw new ToolInputError(`"${missing}" is required`)
        const input = Object.fromEntries(
          Object.keys(game.inputs).flatMap(key =>
            args[key] === undefined ? [] : [[key, args[key]]]
          )
        )
        const result: unknown = await game.roll(input)
        return { game: game.id, result }
      }
    })
  }

  return list
}

function rpcResult(id: JsonRpcRequest['id'], result: unknown): Record<string, unknown> {
  return { jsonrpc: '2.0', id: id ?? null, result }
}

function rpcError(
  id: JsonRpcRequest['id'],
  code: number,
  message: string
): Record<string, unknown> {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } }
}

function isRequest(value: unknown): value is JsonRpcRequest {
  return (
    value !== null &&
    typeof value === 'object' &&
    (value as { jsonrpc?: unknown }).jsonrpc === '2.0' &&
    typeof (value as { method?: unknown }).method === 'string'
  )
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id',
  'access-control-expose-headers': 'mcp-session-id'
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS }
  })
}

/**
 * The site's `/mcp` handler. Route `POST` (and `OPTIONS`, `GET`, `DELETE`,
 * which it answers too) for `MCP_PATH` to it.
 */
export function siteMcp(options: SiteMcpOptions): (request: Request) => Promise<Response> {
  const list = tools(options)
  const byName = new Map(list.map(t => [t.name, t]))
  const instructions = [
    `${options.name}'s game data, searched and read from its published dataset (${options.licence.name}: ${options.licence.url}), and dice rolled with RANDSUM.`,
    'Quote entries as given and link the page each result names. The dataset holds only what the site publishes.',
    ...(options.instructions === undefined ? [] : [options.instructions])
  ].join(' ')

  async function call(message: JsonRpcRequest): Promise<Record<string, unknown> | undefined> {
    const { id, method } = message
    const params = message.params ?? {}
    if (id === undefined) return undefined // a notification: nothing to answer
    switch (method) {
      case 'initialize': {
        const asked = params.protocolVersion
        const protocolVersion =
          typeof asked === 'string' && MCP_PROTOCOL_VERSIONS.includes(asked)
            ? asked
            : MCP_PROTOCOL_VERSIONS[0]
        return rpcResult(id, {
          protocolVersion,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: options.name, version: options.version },
          instructions
        })
      }
      case 'ping':
        return rpcResult(id, {})
      case 'tools/list':
        return rpcResult(id, {
          tools: list.map(t => ({
            name: t.name,
            title: t.title,
            description: t.description,
            inputSchema: t.inputSchema,
            annotations: { readOnlyHint: true, openWorldHint: false }
          }))
        })
      case 'tools/call': {
        const tool = typeof params.name === 'string' ? byName.get(params.name) : undefined
        if (tool === undefined) return rpcError(id, -32602, `Unknown tool: ${String(params.name)}`)
        const args = params.arguments
        const input =
          args !== null && typeof args === 'object' && !Array.isArray(args)
            ? (args as Record<string, unknown>)
            : {}
        return rpcResult(id, await run(tool, input))
      }
      default:
        return rpcError(id, -32601, `Method not found: ${method}`)
    }
  }

  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    if (request.method !== 'POST')
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { allow: 'POST, OPTIONS', ...CORS }
      })
    const body: unknown = await request.json().catch(() => undefined)
    if (body === undefined) return json(rpcError(null, -32700, 'Parse error'), 400)
    const batch = Array.isArray(body)
    const messages: unknown[] = batch ? body : [body]
    if (messages.length === 0) return json(rpcError(null, -32600, 'Invalid Request'), 400)
    const answers: Record<string, unknown>[] = []
    for (const message of messages) {
      if (!isRequest(message)) {
        answers.push(rpcError(null, -32600, 'Invalid Request'))
        continue
      }
      const answer = await call(message)
      if (answer !== undefined) answers.push(answer)
    }
    if (answers.length === 0) return new Response(null, { status: 202, headers: CORS })
    return json(batch ? answers : answers[0])
  }
}

async function run(tool: Tool, args: Readonly<Record<string, unknown>>): Promise<ToolResult> {
  try {
    const value = await tool.run(args)
    return {
      content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
      structuredContent: value
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { content: [{ type: 'text', text: message }], isError: true }
  }
}

/**
 * A dataset read from the site's own dataset API files (`/api/v1/…`) through
 * `fetch`, typically the Worker's `ASSETS.fetch`, and kept for the isolate's
 * life. The manifest's list may be named `collections` (the kit's) or
 * `schemas`, and a collection's file may be its rows or `{ items: [...] }`;
 * `skip` leaves collections out (data-only rows, say).
 */
export function datasetFromApi(input: {
  readonly fetch: (url: string) => Promise<Response>
  /** The manifest's absolute URL, which root-relative collection URLs resolve against. */
  readonly index: string
  readonly skip?: readonly string[]
}): () => Promise<readonly McpCollection[]> {
  let loaded: Promise<readonly McpCollection[]> | undefined
  async function get(url: string): Promise<unknown> {
    const response = await input.fetch(url)
    if (!response.ok) throw new Error(`${url}: ${response.status}`)
    return response.json()
  }
  async function load(): Promise<readonly McpCollection[]> {
    const manifest = (await get(input.index)) as {
      collections?: { id: string; name: string; description?: string; data: string }[]
      schemas?: { id: string; name: string; description?: string; data: string }[]
    }
    const entries = (manifest.collections ?? manifest.schemas ?? []).filter(
      c => !(input.skip ?? []).includes(c.id)
    )
    return Promise.all(
      entries.map(async c => {
        const data = await get(new URL(c.data, input.index).href)
        const items = Array.isArray(data)
          ? (data as McpEntity[])
          : Array.isArray((data as { items?: unknown } | null)?.items)
            ? (data as { items: McpEntity[] }).items
            : []
        return { id: c.id, name: c.name, description: c.description, items }
      })
    )
  }
  return () => {
    loaded ??= load().catch((error: unknown) => {
      loaded = undefined
      throw error
    })
    return loaded
  }
}
