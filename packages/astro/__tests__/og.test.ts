import { describe, expect, test } from 'bun:test'
import {
  dataUri,
  h,
  img,
  linkPreviews,
  PREVIEW_HEIGHT,
  PREVIEW_WIDTH,
  packageFile,
  previewRenderer,
  tint
} from '../src/og'

const FONT = packageFile(
  '@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-400-normal.woff',
  import.meta.url
)

/** A PNG's width and height, from its IHDR chunk. */
function pngSize(png: Uint8Array): [number, number] {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  return [view.getUint32(16), view.getUint32(20)]
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47]

describe('h and img', () => {
  test('h leaves out false, null and undefined children', () => {
    expect(h('div', { display: 'flex' }, 'a', false, null, undefined, 0)).toEqual({
      type: 'div',
      props: { style: { display: 'flex' }, children: ['a', 0] }
    })
  })

  test('img sets its size on the element and its style', () => {
    expect(img('data:x', 40, 20, { borderRadius: 4 })).toEqual({
      type: 'img',
      props: {
        src: 'data:x',
        width: 40,
        height: 20,
        style: { width: 40, height: 20, borderRadius: 4 }
      }
    })
  })

  test('dataUri encodes text and bytes alike', () => {
    expect(dataUri('text/plain', 'hi')).toBe('data:text/plain;base64,aGk=')
    expect(dataUri('text/plain', new Uint8Array([104, 105]))).toBe('data:text/plain;base64,aGk=')
  })
})

describe('previewRenderer', () => {
  const template = {
    fonts: () => [{ name: 'Grotesk', data: FONT, weight: 400 as const }],
    draw: (title: string) =>
      h(
        'div',
        {
          width: '100%',
          height: '100%',
          display: 'flex',
          background: '#123',
          color: '#fff',
          fontFamily: 'Grotesk'
        },
        title
      )
  }

  test('draws a PNG at the large card size', async () => {
    const png = await previewRenderer(template)('Lantern light')
    expect([...png.slice(0, 4)]).toEqual(PNG_SIGNATURE)
    expect(pngSize(png)).toEqual([PREVIEW_WIDTH, PREVIEW_HEIGHT])
  })

  test('a template may set its own size, and loads its fonts once', async () => {
    let loaded = 0
    const render = previewRenderer({
      ...template,
      fonts: () => {
        loaded += 1
        return template.fonts()
      },
      width: 600,
      height: 315
    })
    await render('One')
    expect(pngSize(await render('Two'))).toEqual([600, 315])
    expect(loaded).toBe(1)
  })

  test('linkPreviews hands the integration the list and the renderer', async () => {
    const previews = linkPreviews({
      list: () => [['/og/site.png', 'Site'] as const],
      template,
      concurrency: 2
    })
    expect([...previews.list()]).toEqual([['/og/site.png', 'Site']])
    expect(previews.concurrency).toBe(2)
    expect(pngSize(await previews.render('Site'))).toEqual([PREVIEW_WIDTH, PREVIEW_HEIGHT])
    expect(linkPreviews({ list: () => [], template })).not.toHaveProperty('concurrency')
  })
})

describe('tint', () => {
  test('fills a mask with one colour as a PNG data URI', async () => {
    const mask = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#000"/></svg>'
    )
    const uri = await tint(mask, 'image/svg+xml', '#ff0000', 8)
    expect(uri.startsWith('data:image/png;base64,')).toBe(true)
    const png = Buffer.from(uri.slice('data:image/png;base64,'.length), 'base64')
    expect(pngSize(png)).toEqual([8, 8])
  })
})
