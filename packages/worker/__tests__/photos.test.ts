import { describe, expect, test } from 'bun:test'
import {
  dropPhotos,
  looksLike,
  newPhotoKey,
  PHOTO_KEY,
  type PhotoStore,
  putPhoto,
  readPhoto,
  servePhoto
} from '@kithtown/worker/photos'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])
const WEBP = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ') as Uint8Array<ArrayBuffer>
const KEY = '0f8fad5b-d9cb-469f-a165-70867728950e.png'

function upload(body: Uint8Array<ArrayBuffer>, type: string, length = body.byteLength): Request {
  return new Request('https://lantern.example/photos', {
    method: 'POST',
    headers: { 'content-type': type, 'content-length': String(length) },
    body
  })
}

function memoryStore(): PhotoStore & { files: Map<string, { body: ArrayBuffer; owner?: string }> } {
  const files = new Map<string, { body: ArrayBuffer; owner?: string }>()
  return {
    files,
    async put(key, value, options) {
      const owner = options.customMetadata.owner
      files.set(key, owner === undefined ? { body: value } : { body: value, owner })
    },
    async get(key) {
      const file = files.get(key)
      if (file === undefined) return null
      return {
        body: new Response(file.body).body ?? new ReadableStream(),
        httpMetadata: { contentType: 'image/png' },
        httpEtag: '"e1"'
      }
    },
    async head(key) {
      const file = files.get(key)
      if (file === undefined) return null
      return { customMetadata: file.owner === undefined ? {} : { owner: file.owner } }
    },
    async delete(key) {
      files.delete(key)
    }
  }
}

describe('looksLike', () => {
  test('knows each type by its first bytes', () => {
    expect(looksLike('image/png', PNG.buffer)).toBe(true)
    expect(looksLike('image/jpeg', JPEG.buffer)).toBe(true)
    expect(looksLike('image/webp', WEBP.buffer as ArrayBuffer)).toBe(true)
  })

  test('refuses a file that claims another type', () => {
    expect(looksLike('image/jpeg', PNG.buffer)).toBe(false)
    expect(looksLike('image/gif', PNG.buffer)).toBe(false)
  })
})

describe('readPhoto', () => {
  test('takes a picture under the ceiling', async () => {
    const photo = await readPhoto(upload(PNG, 'image/png'), 1024)
    expect(photo?.type).toBe('image/png')
    expect(photo?.extension).toBe('png')
  })

  test('stops reading a body with no length once it passes the ceiling', async () => {
    const big = new Uint8Array(4096)
    big.set(PNG)
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let at = 0; at < big.byteLength; at += 512) controller.enqueue(big.slice(at, at + 512))
        controller.close()
      }
    })
    const chunked = new Request('https://lantern.example/photos', {
      method: 'POST',
      headers: { 'content-type': 'image/png' },
      body: stream,
      duplex: 'half'
    } as RequestInit)
    expect(await readPhoto(chunked, 1024)).toBeNull()
  })

  test('refuses a type it does not take, an oversize file and a disguised one', async () => {
    expect(await readPhoto(upload(PNG, 'image/gif'), 1024)).toBeNull()
    expect(await readPhoto(upload(PNG, 'image/png'), 4)).toBeNull()
    expect(await readPhoto(upload(PNG, 'image/png', 99_999), 1024)).toBeNull()
    expect(
      await readPhoto(upload(new TextEncoder().encode('<svg/>'), 'image/png'), 1024)
    ).toBeNull()
    expect(await readPhoto(upload(new Uint8Array(), 'image/png'), 1024)).toBeNull()
  })
})

describe('keys, storing and serving', () => {
  test('a new key is a UUID and the extension', () => {
    const key = newPhotoKey({ extension: 'webp' })
    expect(PHOTO_KEY.test(key)).toBe(true)
    expect(key.endsWith('.webp')).toBe(true)
  })

  test('serves a stored file for a year, and nothing for a missing one', async () => {
    const store = memoryStore()
    const photo = await readPhoto(upload(PNG, 'image/png'), 1024)
    if (photo === null) throw new Error('expected a photo')
    await putPhoto(store, KEY, photo, 'ash')
    expect(store.files.get(KEY)?.owner).toBe('ash')
    const answer = await servePhoto(store, KEY)
    expect(answer?.headers.get('cache-control')).toContain('immutable')
    expect(answer?.headers.get('x-content-type-options')).toBe('nosniff')
    expect(await servePhoto(store, 'missing.png')).toBeNull()
  })
})

describe('dropPhotos', () => {
  test('deletes only what nothing holds and the same person uploaded', async () => {
    const store = memoryStore()
    const held = '1f8fad5b-d9cb-469f-a165-70867728950e.png'
    const theirs = '2f8fad5b-d9cb-469f-a165-70867728950e.png'
    for (const [key, owner] of [
      [KEY, 'ash'],
      [held, 'ash'],
      [theirs, 'birch']
    ] as const)
      store.files.set(key, { body: PNG.buffer, owner })
    await dropPhotos({
      bucket: store,
      owner: 'ash',
      keys: [KEY, held, theirs, '../escape'],
      held: async key => key === held
    })
    expect([...store.files.keys()].sort()).toEqual([held, theirs].sort())
  })

  test('reads an older owner field when asked', async () => {
    const store = memoryStore()
    store.files.set(KEY, { body: PNG.buffer })
    const head = store.head.bind(store)
    store.head = async key =>
      (await head(key)) === null ? null : { customMetadata: { account: 'ash' } }
    await dropPhotos({
      bucket: store,
      owner: 'ash',
      keys: [KEY],
      held: async () => false,
      ownerFields: ['owner', 'account']
    })
    expect(store.files.has(KEY)).toBe(false)
  })

  test('does nothing without a bucket', async () => {
    await dropPhotos({ bucket: undefined, owner: 'ash', keys: [KEY], held: async () => false })
  })
})
