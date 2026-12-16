import { afterEach, describe, expect, test } from 'bun:test'
import type { LitElement } from 'lit'
import '../src/campaign'
import '../src/campaign-head'
import '../src/seat'
import '../src/visibility'

afterEach(() => {
  document.body.replaceChildren()
})

async function mount<E extends LitElement>(markup: string): Promise<E> {
  document.body.innerHTML = markup
  const element = document.body.firstElementChild as E
  await element.updateComplete
  return element
}

const shadow = (element: Element): ShadowRoot => {
  if (element.shadowRoot === null) throw new Error(`${element.tagName} has no shadow root`)
  return element.shadowRoot
}

describe('st-campaign', () => {
  test('lays out the head, the tabs, the main column and a named rail', async () => {
    const page = await mount(
      '<st-campaign rail-label="Table side"><h1 slot="head">The Drowned Lantern</h1>' +
        '<nav slot="tabs">Tabs</nav><p>Main</p><section slot="rail">Kith.town</section></st-campaign>'
    )
    const root = shadow(page)
    expect(root.querySelector('[part="main"] slot:not([name])')).not.toBeNull()
    const rail = root.querySelector('aside')
    expect(rail?.getAttribute('aria-label')).toBe('Table side')
    expect(rail?.hasAttribute('hidden')).toBe(false)
    expect(root.querySelector('.body')?.classList.contains('has-rail')).toBe(true)
    expect(root.querySelector('main')).toBeNull()
  })

  test('leaves out the head, tabs and rail it was not given', async () => {
    const page = await mount('<st-campaign><p>Main</p></st-campaign>')
    const root = shadow(page)
    expect(root.querySelector('aside')?.hasAttribute('hidden')).toBe(true)
    expect(root.querySelector('aside')?.getAttribute('aria-label')).toBe('Campaign side')
    expect(root.querySelector('[part="head"]')?.hasAttribute('hidden')).toBe(true)
    expect(root.querySelector('[part="tabs"]')?.hasAttribute('hidden')).toBe(true)
  })
})

describe('st-campaign-head', () => {
  test('shows the name, the chip, the pitch, the facts and the actions', async () => {
    const head = await mount(
      '<st-campaign-head heading="The Drowned Lantern"><span slot="chip">You run this</span>' +
        'A drowned city.<span slot="meta">Level 5</span><button slot="actions">Run session</button></st-campaign-head>'
    )
    const root = shadow(head)
    expect(root.querySelector('h1')?.textContent).toBe('The Drowned Lantern')
    for (const part of ['chip', 'pitch', 'meta', 'actions'])
      expect(root.querySelector(`[part="${part}"]`)?.hasAttribute('hidden')).toBe(false)
    expect(root.querySelector('[part="back"]')?.hasAttribute('hidden')).toBe(true)
  })

  test('hides what it was not given', async () => {
    const head = await mount('<st-campaign-head heading="Hull Breach"></st-campaign-head>')
    const root = shadow(head)
    for (const part of ['back', 'chip', 'pitch', 'meta', 'actions'])
      expect(root.querySelector(`[part="${part}"]`)?.hasAttribute('hidden')).toBe(true)
  })
})

describe('st-seat', () => {
  test('names the character, its line and player, and its buttons', async () => {
    const seat = await mount(
      '<st-seat name="Rook" player="Dev" detail="Syndicate Rogue"><p>HP 3/6</p>' +
        '<button slot="actions">Sheet</button></st-seat>'
    )
    const root = shadow(seat)
    expect(root.querySelector('h3')?.textContent).toBe('Rook')
    expect(root.querySelector('[part="detail"]')?.textContent).toBe('Syndicate Rogue · Dev')
    expect(root.querySelector('[part~="tag"]')).toBeNull()
    expect(root.querySelector('[part="actions"]')?.hasAttribute('hidden')).toBe(false)
  })

  test('says you and away in the site’s words, and reflects them for styling', async () => {
    const seat = await mount('<st-seat name="Rook" you away away-label="Not here"></st-seat>')
    const root = shadow(seat)
    expect(root.querySelector('[part~="you"]')?.textContent).toBe('You')
    expect(root.querySelector('[part~="away"]')?.textContent).toBe('Not here')
    expect(seat.hasAttribute('away')).toBe(true)
    expect(root.querySelector('[part="body"]')?.hasAttribute('hidden')).toBe(true)
    expect(root.querySelector('[part="actions"]')?.hasAttribute('hidden')).toBe(true)
  })
})

describe('st-visibility', () => {
  test('is GM only with a lock by default', async () => {
    const tag = await mount('<st-visibility></st-visibility>')
    expect(tag.getAttribute('audience')).toBe('gm')
    const root = shadow(tag)
    expect(root.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(root.querySelector('slot')?.textContent).toBe('GM only')
  })

  test('shared has no lock, and the site’s words replace the default', async () => {
    const tag = await mount('<st-visibility audience="shared">Everyone</st-visibility>')
    const root = shadow(tag)
    expect(root.querySelector('svg')).toBeNull()
    expect(root.querySelector('slot')?.textContent).toBe('Shared')
    expect(tag.textContent).toBe('Everyone')
  })
})
