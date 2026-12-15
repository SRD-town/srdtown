import { describe, expect, test } from 'bun:test'
import {
  COMPONENT_EMBED_MAX_BYTES,
  componentEmbedBytes,
  componentEmbedJson,
  escapeJsonForScript,
  fitsComponentEmbed,
  toComponentsV2
} from '../src/components'

describe('toComponentsV2', () => {
  test('writes each block as its Discord component', () => {
    const json = toComponentsV2({
      accent: 0x123456,
      blocks: [
        { kind: 'text', content: '## Lantern' },
        { kind: 'separator' },
        {
          kind: 'section',
          text: ['A light.'],
          thumbnail: { url: 'https://x.example/a.png', description: 'A lantern' }
        },
        {
          kind: 'section',
          text: ['Roll it'],
          button: { kind: 'action', customId: 'r', label: 'Roll' }
        },
        { kind: 'buttons', buttons: [{ kind: 'link', url: 'https://x.example/', label: 'Open' }] },
        { kind: 'buttons', buttons: [] },
        { kind: 'select', customId: 's', placeholder: 'Pick', options: [] }
      ]
    })
    expect(json).toEqual({
      type: 17,
      accent_color: 0x123456,
      components: [
        { type: 10, content: '## Lantern' },
        { type: 14, divider: true, spacing: 1 },
        {
          type: 9,
          components: [{ type: 10, content: 'A light.' }],
          accessory: {
            type: 11,
            media: { url: 'https://x.example/a.png' },
            description: 'A lantern'
          }
        },
        {
          type: 9,
          components: [{ type: 10, content: 'Roll it' }],
          accessory: { type: 2, style: 2, custom_id: 'r', label: 'Roll', disabled: false }
        },
        { type: 1, components: [{ type: 2, style: 5, url: 'https://x.example/', label: 'Open' }] }
      ]
    })
  })

  test('writes a select with its options', () => {
    const [row] = toComponentsV2({
      accent: 0,
      blocks: [
        {
          kind: 'select',
          customId: 's',
          placeholder: 'Pick',
          options: [
            { label: 'A', value: 'a', description: 'first' },
            { label: 'B', value: 'b' }
          ]
        }
      ]
    }).components as unknown[]
    expect(row).toEqual({
      type: 1,
      components: [
        {
          type: 3,
          custom_id: 's',
          placeholder: 'Pick',
          options: [
            { label: 'A', value: 'a', description: 'first' },
            { label: 'B', value: 'b' }
          ]
        }
      ]
    })
  })
})

describe('sections with nothing beside them', () => {
  test('go as their lines, since Discord refuses a bare Section', () => {
    expect(
      toComponentsV2({ accent: 0, blocks: [{ kind: 'section', text: ['a', 'b'] }] }).components
    ).toEqual([
      { type: 10, content: 'a' },
      { type: 10, content: 'b' }
    ])
  })
})

describe('Component Embed', () => {
  test('keeps link buttons and leaves out what only a bot answers', () => {
    const json = JSON.parse(
      componentEmbedJson({
        accent: 0,
        blocks: [
          {
            kind: 'section',
            text: ['Roll it'],
            button: { kind: 'action', customId: 'r', label: 'Roll' }
          },
          {
            kind: 'buttons',
            buttons: [
              { kind: 'action', customId: 'x', label: 'X' },
              { kind: 'link', url: 'https://x.example/', label: 'Open' }
            ]
          },
          { kind: 'buttons', buttons: [{ kind: 'action', customId: 'y', label: 'Y' }] },
          { kind: 'select', customId: 's', placeholder: 'P', options: [{ label: 'A', value: 'a' }] }
        ]
      })
    )
    expect(json.component.components).toEqual([
      { type: 10, content: 'Roll it' },
      { type: 1, components: [{ type: 2, style: 5, url: 'https://x.example/', label: 'Open' }] }
    ])
  })

  test('is the container under `component`', () => {
    const container = { accent: 1, blocks: [{ kind: 'text', content: 'Hi' }] } as const
    expect(JSON.parse(componentEmbedJson(container))).toEqual({
      component: toComponentsV2(container)
    })
  })

  test('escapes `<` so a name cannot end the script, losslessly', () => {
    const json = componentEmbedJson({ accent: 0, blocks: [{ kind: 'text', content: '</script>' }] })
    const safe = escapeJsonForScript(json)
    expect(safe).not.toContain('<')
    expect(JSON.parse(safe)).toEqual(JSON.parse(json))
  })

  test('measures bytes as served, five more per `<`', () => {
    expect(componentEmbedBytes('"é"')).toBe(4)
    expect(componentEmbedBytes('"<<"')).toBe(14)
    expect(componentEmbedBytes(escapeJsonForScript('"<<"'))).toBe(14)
  })

  test('fits the budget until it does not', () => {
    const text = (n: number) =>
      ({ accent: 0, blocks: [{ kind: 'text', content: 'x'.repeat(n) }] }) as const
    const overhead = componentEmbedBytes(componentEmbedJson(text(0)))
    expect(fitsComponentEmbed(text(COMPONENT_EMBED_MAX_BYTES - overhead))).toBe(true)
    expect(fitsComponentEmbed(text(COMPONENT_EMBED_MAX_BYTES - overhead + 1))).toBe(false)
  })
})
