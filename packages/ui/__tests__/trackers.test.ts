import { afterEach, describe, expect, test } from 'bun:test'
import '../src/track'
import '../src/clock'
import '../src/feed'
import type { StClock } from '../src/clock'
import type { StFeed } from '../src/feed'
import type { StCountChangeEvent, StTrack } from '../src/track'

afterEach(() => {
  document.body.replaceChildren()
})

async function mount<T extends HTMLElement & { updateComplete: Promise<boolean> }>(
  markup: string
): Promise<T> {
  document.body.innerHTML = markup
  const element = document.body.firstElementChild as T
  await element.updateComplete
  return element
}

const shadow = (element: Element): ShadowRoot => {
  if (element.shadowRoot === null) throw new Error(`${element.tagName} has no shadow root`)
  return element.shadowRoot
}

const key = (target: Element, name: string): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
}

describe('st-track', () => {
  test('draws max marks, value of them filled, as a picture with its count', async () => {
    const track = await mount<StTrack>('<st-track label="Fear" max="6" value="4"></st-track>')
    const root = shadow(track)
    expect(root.querySelectorAll('[part~="mark"]').length).toBe(6)
    expect(root.querySelectorAll('[part~="filled"]').length).toBe(4)
    expect(root.querySelector('[part="track"]')?.getAttribute('aria-label')).toBe('Fear: 4 of 6')
    expect(root.querySelector('[role="slider"]')).toBeNull()
  })

  test('keeps the value within its marks', async () => {
    const track = await mount<StTrack>('<st-track max="3" value="9"></st-track>')
    expect(shadow(track).querySelectorAll('[part~="filled"]').length).toBe(3)
  })

  test('editable, a press sets the value and says so; pressing the last mark clears it', async () => {
    const track = await mount<StTrack>(
      '<st-track label="Hope" max="5" value="2" editable></st-track>'
    )
    const heard: number[] = []
    track.addEventListener('st-change', event =>
      heard.push((event as StCountChangeEvent).detail.value)
    )
    const marks = (): HTMLElement[] => [
      ...shadow(track).querySelectorAll<HTMLElement>('[part~="mark"]')
    ]
    marks()[3]?.click()
    await track.updateComplete
    expect(track.value).toBe(4)
    marks()[3]?.click()
    await track.updateComplete
    expect(track.value).toBe(3)
    expect(heard).toEqual([4, 3])
    const slider = shadow(track).querySelector('[role="slider"]')
    expect(slider?.getAttribute('aria-valuenow')).toBe('3')
    expect(slider?.getAttribute('aria-valuetext')).toBe('3 of 5')
  })

  test('editable, keys step it and Home and End empty and fill it', async () => {
    const track = await mount<StTrack>('<st-track max="4" value="1" editable></st-track>')
    const slider = shadow(track).querySelector('[role="slider"]') as Element
    key(slider, 'ArrowRight')
    await track.updateComplete
    expect(track.value).toBe(2)
    key(slider, 'End')
    await track.updateComplete
    expect(track.value).toBe(4)
    key(slider, 'ArrowUp')
    await track.updateComplete
    expect(track.value).toBe(4)
    key(slider, 'Home')
    await track.updateComplete
    expect(track.value).toBe(0)
  })

  test('a page that keeps the value cancels the change', async () => {
    const track = await mount<StTrack>('<st-track max="4" value="1" editable></st-track>')
    track.addEventListener('st-change', event => event.preventDefault())
    shadow(track).querySelectorAll<HTMLElement>('[part~="mark"]')[2]?.click()
    await track.updateComplete
    expect(track.value).toBe(1)
  })
})

describe('st-clock', () => {
  test('cuts the circle into segments, value of them filled, with its label under it', async () => {
    const clock = await mount<StClock>(
      '<st-clock label="Reinforcements" segments="6" value="2"></st-clock>'
    )
    const root = shadow(clock)
    expect(root.querySelectorAll('[part~="segment"]').length).toBe(6)
    expect(root.querySelectorAll('[part~="filled"]').length).toBe(2)
    expect(root.querySelector('[part="label"]')?.textContent).toBe('Reinforcements')
    expect(root.querySelector('[part="clock"]')?.getAttribute('aria-label')).toBe(
      'Reinforcements: 2 of 6'
    )
  })

  test('editable, a segment press and the keys set it, in the site words', async () => {
    const clock = await mount<StClock>(
      '<st-clock label="Ritual" segments="4" value="0" value-text="Not begun" editable></st-clock>'
    )
    const slider = shadow(clock).querySelector('[role="slider"]') as Element
    expect(slider.getAttribute('aria-valuetext')).toBe('Not begun')
    shadow(clock)
      .querySelectorAll('[part~="segment"]')[2]
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await clock.updateComplete
    expect(clock.value).toBe(3)
    key(slider, 'ArrowLeft')
    await clock.updateComplete
    expect(clock.value).toBe(2)
  })

  test('a clock of one segment is a whole circle', async () => {
    const clock = await mount<StClock>('<st-clock segments="1" value="1"></st-clock>')
    expect(shadow(clock).querySelector('[part~="segment"]')?.getAttribute('d')).toContain(' A ')
  })
})

describe('st-feed', () => {
  test('is a polite log of its lines, named in the site words', async () => {
    const feed = await mount<StFeed>(
      '<st-feed label="Feed"><p>Ash rolled.</p><p slot="empty">Nothing yet.</p></st-feed>'
    )
    const lines = shadow(feed).querySelector('[part="lines"]')
    expect(lines?.getAttribute('role')).toBe('log')
    expect(lines?.getAttribute('aria-live')).toBe('polite')
    expect(lines?.getAttribute('aria-label')).toBe('Feed')
    expect(shadow(feed).querySelector('[part="empty"]')?.hasAttribute('hidden')).toBe(true)
  })

  test('shows its empty words until a line arrives', async () => {
    const feed = await mount<StFeed>('<st-feed><p slot="empty">Nothing yet.</p></st-feed>')
    const empty = (): Element | null => shadow(feed).querySelector('[part="empty"]')
    expect(empty()?.hasAttribute('hidden')).toBe(false)
    const line = document.createElement('p')
    line.textContent = 'Ash rolled.'
    feed.prepend(line)
    await new Promise(resolve => setTimeout(resolve, 0))
    await feed.updateComplete
    expect(empty()?.hasAttribute('hidden')).toBe(true)
  })
})
