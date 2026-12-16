/**
 * Link preview images, drawn ahead at build. Satori lays a site's template out
 * as SVG and resvg rasterises it to PNG, both in Node: a site hands the result
 * to the integration's `previews`, which writes every image into the build and
 * draws one on request in dev. Nothing here runs in a Worker, so a preview
 * never costs a request anything.
 *
 * The kit owns the drawing; each site owns its look: its template (`draw`),
 * its fonts and its colours. `satori` and `@resvg/resvg-js` are optional peers,
 * loaded only when the first image is drawn.
 */

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import type { Previews } from './files'

/** The size Discord, Slack, iMessage and X show a large link card at. */
export const PREVIEW_WIDTH = 1200
export const PREVIEW_HEIGHT = 630

/** A font Satori lays text in: the file's bytes (woff or ttf, not woff2). */
export interface PreviewFont {
  readonly name: string
  readonly data: ArrayBuffer | Uint8Array
  readonly weight?: 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900
  readonly style?: 'normal' | 'italic'
}

/** One element of a template: `h()` and `img()` make them, and so does a React element. */
export interface PreviewNode {
  readonly type: unknown
  readonly props: object
}

/** A child of `h()`: `false`, `null` and `undefined` are left out, so `cond && node` works. */
export type PreviewChild = PreviewNode | string | number | false | null | undefined

/** Inline CSS, as Satori reads it: flexbox, no classes, no stylesheet. */
export type PreviewStyle = Readonly<Record<string, string | number | undefined>>

/** An element, without JSX: `h('div', { display: 'flex' }, 'text', child)`. */
export function h(type: string, style: PreviewStyle, ...children: PreviewChild[]): PreviewNode {
  const kept = children.filter(child => child !== false && child !== null && child !== undefined)
  return { type, props: { style, children: kept } }
}

/** An image of a fixed size; `src` is a data URI (`dataUri`) or an absolute URL. */
export function img(
  src: string,
  width: number,
  height: number = width,
  style: PreviewStyle = {}
): PreviewNode {
  return { type: 'img', props: { src, width, height, style: { width, height, ...style } } }
}

/** Bytes or text as a data URI, to put an image or SVG straight into a template. */
export function dataUri(mime: string, data: Uint8Array | string): string {
  return `data:${mime};base64,${Buffer.from(data).toString('base64')}`
}

/**
 * A file out of an installed package, read as bytes, resolved from `from` (the
 * site's `import.meta.url`): `packageFile('@fontsource/montserrat/files/montserrat-latin-400-normal.woff', import.meta.url)`.
 */
export function packageFile(specifier: string, from: string | URL): Uint8Array {
  return readFileSync(createRequire(from).resolve(specifier))
}

/** A site's look: its fonts and how one preview is drawn. */
export interface PreviewTemplate<P> {
  /** The fonts the template names. A function is called once, on the first image. */
  readonly fonts: readonly PreviewFont[] | (() => readonly PreviewFont[])
  /** One preview as a tree of elements, `PREVIEW_WIDTH` by `PREVIEW_HEIGHT` unless set below. */
  draw(preview: P): PreviewNode | Promise<PreviewNode>
  readonly width?: number
  readonly height?: number
}

type Satori = typeof import('satori').default
type Resvg = typeof import('@resvg/resvg-js')

let engines: Promise<{ satori: Satori; resvg: Resvg }> | undefined

/** Satori and resvg, imported once; a missing one says what to install. */
function loadEngines(): Promise<{ satori: Satori; resvg: Resvg }> {
  engines ??= Promise.all([import('satori'), import('@resvg/resvg-js')]).then(
    ([satori, resvg]) => ({ satori: satori.default, resvg }),
    (error: unknown) => {
      engines = undefined
      throw new Error(
        "Link previews need satori and @resvg/resvg-js: add both to the site's devDependencies",
        { cause: error }
      )
    }
  )
  return engines
}

/** An SVG as PNG bytes, `width` wide, rasterised off the main thread. */
export async function rasterise(svg: string, width: number): Promise<Uint8Array> {
  const { resvg } = await loadEngines()
  const image = await resvg.renderAsync(svg, { fitTo: { mode: 'width', value: width } })
  return image.asPng()
}

/**
 * A mask image (the shape in its alpha) filled with one colour, as a PNG data
 * URI: what CSS `mask` does on the site, which Satori can't.
 */
export async function tint(
  image: Uint8Array,
  mime: string,
  color: string,
  width: number,
  height: number = width
): Promise<string> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}"><filter id="t"><feFlood flood-color="${color}"/><feComposite in2="SourceAlpha" operator="in"/></filter><image width="${width}" height="${height}" xlink:href="${dataUri(mime, image)}" filter="url(#t)"/></svg>`
  return dataUri('image/png', await rasterise(svg, width))
}

/** Draws one preview to PNG bytes with a site's template. */
export function previewRenderer<P>(
  template: PreviewTemplate<P>
): (preview: P) => Promise<Uint8Array> {
  const width = template.width ?? PREVIEW_WIDTH
  const height = template.height ?? PREVIEW_HEIGHT
  let fonts: PreviewFont[] | undefined
  return async preview => {
    const { satori } = await loadEngines()
    fonts ??= [...(typeof template.fonts === 'function' ? template.fonts() : template.fonts)]
    const tree = await template.draw(preview)
    const svg = await satori(tree as Parameters<Satori>[0], {
      width,
      height,
      fonts: fonts as Parameters<Satori>[1]['fonts']
    })
    return rasterise(svg, width)
  }
}

/** A site's previews for the integration: every path and what it shows, drawn with its template. */
export function linkPreviews<P>(options: {
  /** Every preview: its served path (`/og/spells/fireball.png`) and what it shows. */
  readonly list: () => Iterable<readonly [path: string, preview: P]>
  readonly template: PreviewTemplate<P>
  /** How many are drawn at once in a build. Default 8. */
  readonly concurrency?: number
}): Previews<P> {
  const previews: Previews<P> = { list: options.list, render: previewRenderer(options.template) }
  return options.concurrency === undefined
    ? previews
    : { ...previews, concurrency: options.concurrency }
}
