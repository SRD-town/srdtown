import { describe, expect, test } from 'bun:test'
import type { McpCollection } from '../src/mcp'
import { datasetFromApi, MCP_PROTOCOL_VERSIONS, siteMcp } from '../src/mcp'

/** An invented game: no real game text anywhere in these tests. */
const dataset: McpCollection[] = [
  {
    id: 'lanterns',
    name: 'Lanterns',
    description: 'Lights to carry',
    items: [
      { slug: 'moth-lamp', name: 'Moth Lamp', text: 'Draws moths. Burns for an hour.' },
      { slug: 'lamp-of-ash', name: 'Lamp of Ash', text: 'Burns grey.' },
      { slug: 'glimmer', name: 'Glimmer', text: 'A small lamp for a pocket.' }
    ]
  },
  {
    id: 'rules',
    name: 'Rules',
    items: [{ slug: 'dimming', name: 'Dimming', text: 'When a lantern burns out, roll a d6.' }]
  }
]

function mcp(extra: Partial<Parameters<typeof siteMcp>[0]> = {}) {
  return siteMcp({
    name: 'Lantern',
    version: '1.0.0',
    site: 'https://lantern.example/',
    licence: { name: 'Example Licence', url: 'https://lantern.example/licence' },
    dataset: async () => dataset,
    rules: ['rules'],
    page: (collection, entity) => `/${collection}/${String(entity.slug)}/`,
    ...extra
  })
}

async function rpc(
  handler: (r: Request) => Promise<Response>,
  body: unknown
): Promise<{ status: number; json: unknown }> {
  const response = await handler(
    new Request('https://lantern.example/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream'
      },
      body: JSON.stringify(body)
    })
  )
  const text = await response.text()
  return { status: response.status, json: text === '' ? undefined : JSON.parse(text) }
}

async function callTool(
  handler: (r: Request) => Promise<Response>,
  name: string,
  args: Record<string, unknown>
): Promise<{
  isError?: boolean
  structuredContent?: Record<string, unknown>
  content: { text: string }[]
}> {
  const { json } = await rpc(handler, {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name, arguments: args }
  })
  return (json as { result: never }).result
}

describe('siteMcp', () => {
  test('initialize agrees a version it speaks and offers tools', async () => {
    const { json } = await rpc(mcp(), {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 't', version: '1' }
      }
    })
    const result = (json as { result: Record<string, unknown> }).result
    expect(result.protocolVersion).toBe('2025-06-18')
    expect(result.capabilities).toEqual({ tools: { listChanged: false } })
    expect(result.serverInfo).toEqual({ name: 'Lantern', version: '1.0.0' })
    const unknown = await rpc(mcp(), {
      jsonrpc: '2.0',
      id: 2,
      method: 'initialize',
      params: { protocolVersion: '1999-01-01' }
    })
    expect((unknown.json as { result: { protocolVersion: string } }).result.protocolVersion).toBe(
      MCP_PROTOCOL_VERSIONS[0] as string
    )
  })

  test('a notification gets 202 and no body', async () => {
    const { status, json } = await rpc(mcp(), {
      jsonrpc: '2.0',
      method: 'notifications/initialized'
    })
    expect(status).toBe(202)
    expect(json).toBeUndefined()
  })

  test('only POST and OPTIONS', async () => {
    const handler = mcp()
    expect((await handler(new Request('https://lantern.example/mcp'))).status).toBe(405)
    expect(
      (await handler(new Request('https://lantern.example/mcp', { method: 'OPTIONS' }))).status
    ).toBe(204)
  })

  test('bad JSON and unknown methods are JSON-RPC errors', async () => {
    const handler = mcp()
    const bad = await handler(
      new Request('https://lantern.example/mcp', { method: 'POST', body: '{' })
    )
    expect(bad.status).toBe(400)
    const { json } = await rpc(handler, { jsonrpc: '2.0', id: 3, method: 'nope' })
    expect((json as { error: { code: number } }).error.code).toBe(-32601)
  })

  test('tools/list names rules only when the site has rules, roll_game only with a game', async () => {
    const names = async (handler: (r: Request) => Promise<Response>) => {
      const { json } = await rpc(handler, { jsonrpc: '2.0', id: 1, method: 'tools/list' })
      return (json as { result: { tools: { name: string }[] } }).result.tools.map(t => t.name)
    }
    expect(await names(mcp())).toEqual(['collections', 'search', 'lookup', 'rules', 'roll'])
    expect(await names(mcp({ rules: [] }))).toEqual(['collections', 'search', 'lookup', 'roll'])
    const game = { id: 'lantern', name: 'Lantern', inputs: {}, roll: () => 1 }
    expect(await names(mcp({ game }))).toContain('roll_game')
  })

  test('collections counts and marks rules', async () => {
    const result = await callTool(mcp(), 'collections', {})
    expect(result.structuredContent?.collections).toEqual([
      { id: 'lanterns', name: 'Lanterns', description: 'Lights to carry', count: 3 },
      { id: 'rules', name: 'Rules', count: 1, rules: true }
    ])
  })

  test('search ranks exact, then prefix, then name words, then text', async () => {
    const result = await callTool(mcp(), 'search', { term: 'lamp' })
    const results = result.structuredContent?.results as {
      name: string
      match?: string
      page?: string
    }[]
    expect(results.map(r => r.name)).toEqual(['Lamp of Ash', 'Moth Lamp', 'Glimmer'])
    expect(results[2]?.match).toContain('small lamp')
    expect(results[0]?.page).toBe('https://lantern.example/lanterns/lamp-of-ash/')
  })

  test('search folds case and accents, and keeps to a collection', async () => {
    const result = await callTool(mcp(), 'search', { term: 'BÚRNS', collection: 'rules' })
    expect(
      (result.structuredContent?.results as { name: string }[] | undefined)?.map(r => r.name)
    ).toEqual(['Dimming'])
    const missing = await callTool(mcp(), 'search', { term: 'x', collection: 'nowhere' })
    expect(missing.isError).toBe(true)
  })

  test('lookup by slug or by name, and refuses what is not there', async () => {
    const bySlug = await callTool(mcp(), 'lookup', { collection: 'lanterns', slug: 'glimmer' })
    expect(bySlug.structuredContent?.entity).toEqual(dataset[0]?.items[2] as never)
    const byName = await callTool(mcp(), 'lookup', { collection: 'lanterns', slug: 'moth lamp' })
    expect((byName.structuredContent?.entity as { slug: string } | undefined)?.slug).toBe(
      'moth-lamp'
    )
    const missing = await callTool(mcp(), 'lookup', { collection: 'lanterns', slug: 'sun' })
    expect(missing.isError).toBe(true)
    expect(missing.content[0]?.text).toContain('No "sun"')
  })

  test('rules reads only the rules collections', async () => {
    const result = await callTool(mcp(), 'rules', { term: 'lantern' })
    const results = result.structuredContent?.results as { collection: string }[]
    expect(results.map(r => r.collection)).toEqual(['rules'])
  })

  test('roll rolls notation and refuses anything else', async () => {
    const result = await callTool(mcp(), 'roll', { notation: '2d6' })
    const total = result.structuredContent?.total as number
    expect(total).toBeGreaterThanOrEqual(2)
    expect(total).toBeLessThanOrEqual(12)
    expect((await callTool(mcp(), 'roll', { notation: 'a lot' })).isError).toBe(true)
  })

  test('roll_game passes only declared inputs and requires the required ones', async () => {
    const seen: Record<string, unknown>[] = []
    const game = {
      id: 'lantern',
      name: 'Lantern',
      inputs: {
        dice: { type: 'integer' as const, minimum: 1, maximum: 6 },
        bright: { type: 'boolean' as const, default: false }
      },
      roll: async (input: Readonly<Record<string, unknown>>) => {
        seen.push({ ...input })
        return { total: 4 }
      }
    }
    const handler = mcp({ game })
    const { json } = await rpc(handler, { jsonrpc: '2.0', id: 1, method: 'tools/list' })
    const tool = (
      json as { result: { tools: { name: string; inputSchema: unknown }[] } }
    ).result.tools.find(t => t.name === 'roll_game')
    expect(tool?.inputSchema).toEqual({
      type: 'object',
      properties: {
        dice: { type: 'integer', minimum: 1, maximum: 6 },
        bright: { type: 'boolean', default: false }
      },
      required: ['dice'],
      additionalProperties: false
    })
    expect((await callTool(handler, 'roll_game', { bright: true })).isError).toBe(true)
    const ok = await callTool(handler, 'roll_game', { dice: 2, stray: 1 })
    expect(ok.structuredContent).toEqual({ game: 'lantern', result: { total: 4 } })
    expect(seen).toEqual([{ dice: 2 }])
  })

  test('a batch gets an array back', async () => {
    const { json } = await rpc(mcp(), [
      { jsonrpc: '2.0', id: 1, method: 'ping' },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'ping' }
    ])
    expect(json).toEqual([
      { jsonrpc: '2.0', id: 1, result: {} },
      { jsonrpc: '2.0', id: 2, result: {} }
    ])
  })
})

describe('datasetFromApi', () => {
  test('reads the manifest and each collection once, under either list name', async () => {
    const fetched: string[] = []
    const files: Record<string, unknown> = {
      'https://lantern.example/api/v1/index.json': {
        schemas: [
          { id: 'lanterns', name: 'Lanterns', data: '/api/v1/lanterns.json' },
          { id: 'wicks', name: 'Wicks', data: '/api/v1/wicks.json' },
          { id: 'moths', name: 'Moths', data: 'moths.json' }
        ]
      },
      'https://lantern.example/api/v1/lanterns.json': [{ slug: 'glimmer', name: 'Glimmer' }],
      'https://lantern.example/api/v1/moths.json': {
        count: 1,
        items: [{ slug: 'pale', name: 'Pale' }]
      }
    }
    const load = datasetFromApi({
      index: 'https://lantern.example/api/v1/index.json',
      skip: ['wicks'],
      fetch: async url => {
        fetched.push(url)
        return url in files ? Response.json(files[url]) : new Response('', { status: 404 })
      }
    })
    const first = await load()
    await load()
    expect(first).toEqual([
      {
        id: 'lanterns',
        name: 'Lanterns',
        description: undefined,
        items: [{ slug: 'glimmer', name: 'Glimmer' }]
      },
      {
        id: 'moths',
        name: 'Moths',
        description: undefined,
        items: [{ slug: 'pale', name: 'Pale' }]
      }
    ])
    expect(fetched).toEqual([
      'https://lantern.example/api/v1/index.json',
      'https://lantern.example/api/v1/lanterns.json',
      'https://lantern.example/api/v1/moths.json'
    ])
  })

  test('a failed load is forgotten so the next call tries again', async () => {
    let calls = 0
    const load = datasetFromApi({
      index: 'https://lantern.example/i.json',
      fetch: async () => {
        calls += 1
        return calls === 1 ? new Response('', { status: 500 }) : Response.json({ collections: [] })
      }
    })
    await expect(load()).rejects.toThrow('500')
    expect(await load()).toEqual([])
  })
})
