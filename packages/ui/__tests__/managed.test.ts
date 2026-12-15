import { afterEach, describe, expect, test } from 'bun:test'
import type { LitElement } from 'lit'
import '../src/managed-by'
import '../src/managed-panel'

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

describe('st-managed-by', () => {
  test('names the table on Kith and links to it', async () => {
    const line = await mount(
      '<st-managed-by name="The Hollow Crown" href="https://kith.town/table/campaign/c1"></st-managed-by>'
    )
    const link = shadow(line).querySelector('a')
    expect(link?.getAttribute('href')).toBe('https://kith.town/table/campaign/c1')
    expect(link?.textContent).toBe('The Hollow Crown')
    expect(shadow(line).querySelector('p')?.textContent).toContain('Run on Kith')
  })

  test("invites an unmanaged table to Kith's front door", async () => {
    const line = await mount('<st-managed-by></st-managed-by>')
    const link = shadow(line).querySelector('a')
    expect(link?.getAttribute('href')).toBe('https://kith.town/')
    expect(link?.textContent).toBe('Run this campaign on kith.town')
  })

  test("takes the site's own words, and a new tab gets noopener", async () => {
    const line = await mount('<st-managed-by target="_blank">Plan it on Kith</st-managed-by>')
    const link = shadow(line).querySelector('a')
    expect(link?.getAttribute('target')).toBe('_blank')
    expect(link?.getAttribute('rel')).toContain('noopener')
    expect(link?.querySelector('slot')).not.toBeNull()
  })
})

test('st-managed-by shows a named table with no address without a link', async () => {
  const line = await mount('<st-managed-by name="The Hollow Crown"></st-managed-by>')
  expect(shadow(line).querySelector('a')).toBeNull()
  expect(shadow(line).querySelector('slot')?.textContent).toBe('The Hollow Crown')
})

describe('st-managed-panel', () => {
  test('a cleared time says nothing is scheduled again', async () => {
    const panel = await mount<LitElement>(
      '<st-managed-panel heading="The Hollow Crown" when="Fri 15 Jan, 7pm"></st-managed-panel>'
    )
    panel.removeAttribute('when')
    await panel.updateComplete
    expect(shadow(panel).querySelector('time')).toBeNull()
    expect(shadow(panel).querySelector('[part="when"]')?.textContent).toContain(
      'Nothing scheduled yet.'
    )
  })

  test('is the table, when it next plays, its facts and its buttons', async () => {
    const panel = await mount(
      '<st-managed-panel heading="The Hollow Crown" href="https://kith.town/table/campaign/c1" ' +
        'when="Fri 15 Jan, 7pm" datetime="2027-01-15T19:00:00Z">2 in, 1 maybe.' +
        '<button slot="actions">In</button></st-managed-panel>'
    )
    const root = shadow(panel)
    expect(root.querySelector('h2 a')?.getAttribute('href')).toBe(
      'https://kith.town/table/campaign/c1'
    )
    expect(root.querySelector('time')?.getAttribute('datetime')).toBe('2027-01-15T19:00:00Z')
    expect(root.querySelector('time')?.textContent).toBe('Fri 15 Jan, 7pm')
    expect(root.querySelector('[part="detail"]')?.hasAttribute('hidden')).toBe(false)
    expect(root.querySelector('[part="actions"]')?.hasAttribute('hidden')).toBe(false)
  })

  test('says nothing is scheduled, and hides what it was not given', async () => {
    const panel = await mount('<st-managed-panel heading="The Hollow Crown"></st-managed-panel>')
    await new Promise(resolve => setTimeout(resolve, 0))
    await (panel as LitElement).updateComplete
    const root = shadow(panel)
    expect(root.querySelector('[part="when"]')?.textContent).toContain('Nothing scheduled yet.')
    expect(root.querySelector('h2 a')).toBeNull()
    expect(root.querySelector('[part="detail"]')?.hasAttribute('hidden')).toBe(true)
    expect(root.querySelector('[part="actions"]')?.hasAttribute('hidden')).toBe(true)
  })
})
