import { afterEach, describe, expect, test } from 'bun:test'
import '../src/live'
import type { StLive, StLiveOpenEvent } from '../src/live'

afterEach(() => {
  document.body.replaceChildren()
})

async function mount(markup: string): Promise<StLive> {
  document.body.innerHTML = markup
  const element = document.body.firstElementChild as StLive
  await element.updateComplete
  return element
}

const shadow = (element: Element): ShadowRoot => {
  if (element.shadowRoot === null) throw new Error(`${element.tagName} has no shadow root`)
  return element.shadowRoot
}

const FULL =
  '<st-live main-label="Opposition" side-label="Table" bottom-label="Feed">' +
  '<header slot="bar">Bar</header><section>Main</section>' +
  '<section slot="side">Seats</section><section slot="bottom">Fear</section>' +
  '<section slot="bottom">Feed</section><div slot="foot">Live</div></st-live>'

describe('st-live', () => {
  test('lays out the bar, the three regions and the foot, each with its slot', async () => {
    const live = await mount(FULL)
    const root = shadow(live)
    for (const part of ['bar', 'main', 'side', 'bottom', 'foot']) {
      expect(root.querySelector(`[part="${part}"]`)?.hasAttribute('hidden')).toBe(false)
    }
    expect(root.querySelector('[part="strip"]')?.hasAttribute('hidden')).toBe(true)
    expect(root.querySelector('[part="pinned"]')?.hasAttribute('hidden')).toBe(true)
  })

  test('names one tab per filled region in the site words, the open one selected', async () => {
    const live = await mount(FULL)
    const tabs = [...shadow(live).querySelectorAll('[role="tab"]')]
    expect(tabs.map(t => t.textContent?.trim())).toEqual(['Opposition', 'Table', 'Feed'])
    expect(tabs.map(t => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    expect(tabs[1]?.getAttribute('aria-controls')).toBe('region-side')
  })

  test('drops the tab and the region for an empty slot', async () => {
    const live = await mount(
      '<st-live><section>Main</section><section slot="side">Seats</section></st-live>'
    )
    const root = shadow(live)
    expect(root.querySelectorAll('[role="tab"]').length).toBe(2)
    expect(root.querySelector('[part="bottom"]')?.hasAttribute('hidden')).toBe(true)
    expect(root.querySelector('.body')?.classList.contains('no-bottom')).toBe(true)
  })

  test('hides the tab row when the main area is all there is', async () => {
    const live = await mount('<st-live><section>Main</section></st-live>')
    expect(shadow(live).querySelector('[part="tabs"]')?.hasAttribute('hidden')).toBe(true)
  })

  test('a tab opens its region and says so once', async () => {
    const live = await mount(FULL)
    const heard: string[] = []
    live.addEventListener('st-live-open', event =>
      heard.push((event as StLiveOpenEvent).detail.open)
    )
    const side = shadow(live).querySelector<HTMLButtonElement>('#tab-side')
    side?.click()
    await live.updateComplete
    side?.click()
    await live.updateComplete
    expect(live.open).toBe('side')
    expect(live.getAttribute('open')).toBe('side')
    expect(heard).toEqual(['side'])
  })

  test('arrow keys, Home and End move between the tabs', async () => {
    const live = await mount(FULL)
    const key = async (name: string) => {
      shadow(live)
        .querySelector('[aria-selected="true"]')
        ?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
      await live.updateComplete
    }
    await key('ArrowRight')
    expect(live.open).toBe('side')
    await key('End')
    expect(live.open).toBe('bottom')
    await key('ArrowRight')
    expect(live.open).toBe('main')
    await key('ArrowLeft')
    expect(live.open).toBe('bottom')
    await key('Home')
    expect(live.open).toBe('main')
  })

  test('marks a waiting region on its tab, in the site words', async () => {
    const live = await mount(
      FULL.replace('<st-live ', '<st-live waiting="bottom" waiting-label="New roll" ')
    )
    const dot = shadow(live).querySelector('#tab-bottom [part="dot"]')
    expect(dot?.getAttribute('aria-label')).toBe('New roll')
    expect(shadow(live).querySelector('#tab-side [part="dot"]')).toBeNull()
  })

  test('falls back to the main area for an unknown region', async () => {
    const live = await mount(FULL.replace('<st-live ', '<st-live open="nowhere" '))
    await live.updateComplete
    expect(live.open).toBe('main')
  })

  test('table mode shows the focus screen in the regions place and no tabs', async () => {
    const live = await mount(
      FULL.replace('</st-live>', '<div slot="focus">Roll</div></st-live>').replace(
        '<st-live ',
        '<st-live mode="table" '
      )
    )
    const root = shadow(live)
    expect(root.querySelector('[part="focus"]')).not.toBeNull()
    expect(root.querySelector('[part="tabs"]')?.hasAttribute('hidden')).toBe(true)
    live.mode = 'play'
    await live.updateComplete
    expect(root.querySelector('[part="focus"]')).toBeNull()
  })

  test('keeps the screen awake in table mode, and lets it go after', async () => {
    const calls: string[] = []
    const wakeLock = {
      request: async () => {
        calls.push('request')
        return { release: async () => void calls.push('release') }
      }
    }
    Object.defineProperty(navigator, 'wakeLock', { value: wakeLock, configurable: true })
    try {
      const live = await mount(FULL.replace('<st-live ', '<st-live mode="table" '))
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(calls).toEqual(['request'])
      live.mode = 'play'
      await live.updateComplete
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(calls).toEqual(['request', 'release'])
    } finally {
      Reflect.deleteProperty(navigator, 'wakeLock')
    }
  })

  test('fills the window below its top', async () => {
    const live = await mount(FULL)
    expect(live.style.getPropertyValue('--_fill')).toMatch(/px$/)
  })
})

describe('st-live, edges', () => {
  test('lets go of a wake lock that arrives after table mode ended', async () => {
    const calls: string[] = []
    let grant: (() => void) | undefined
    const wakeLock = {
      request: () =>
        new Promise<{ release: () => Promise<void> }>(resolve => {
          calls.push('request')
          grant = () => resolve({ release: async () => void calls.push('release') })
        })
    }
    Object.defineProperty(navigator, 'wakeLock', { value: wakeLock, configurable: true })
    try {
      const live = await mount(FULL.replace('<st-live ', '<st-live mode="table" '))
      await new Promise(resolve => setTimeout(resolve, 0))
      live.mode = 'play'
      await live.updateComplete
      grant?.()
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(calls).toEqual(['request', 'release'])
    } finally {
      Reflect.deleteProperty(navigator, 'wakeLock')
    }
  })

  test('asks for the lock again when moved in the page', async () => {
    const calls: string[] = []
    const wakeLock = {
      request: async () => {
        calls.push('request')
        return { release: async () => void calls.push('release') }
      }
    }
    Object.defineProperty(navigator, 'wakeLock', { value: wakeLock, configurable: true })
    try {
      const live = await mount(FULL.replace('<st-live ', '<st-live mode="table" '))
      await new Promise(resolve => setTimeout(resolve, 0))
      const box = document.createElement('div')
      document.body.append(box)
      box.append(live)
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(calls).toEqual(['request', 'release', 'request'])
    } finally {
      Reflect.deleteProperty(navigator, 'wakeLock')
    }
  })

  test('shows the main area while the open region is empty, then the region once it fills', async () => {
    const opened: string[] = []
    document.addEventListener('st-live-open', event =>
      opened.push((event as StLiveOpenEvent).detail.open)
    )
    const live = await mount('<st-live open="side"><section>Main</section></st-live>')
    const body = (): Element | null => shadow(live).querySelector('[part="body"]')
    expect(live.open).toBe('side')
    expect(body()?.classList.contains('open-main')).toBe(true)
    const side = document.createElement('section')
    side.slot = 'side'
    live.append(side)
    await new Promise(resolve => setTimeout(resolve, 0))
    await live.updateComplete
    expect(body()?.classList.contains('open-side')).toBe(true)
    expect(opened).toEqual([])
  })

  test('shows the foot in place of the tab row when there are no tabs', async () => {
    const live = await mount(
      '<st-live><section>Main</section><div slot="foot">Live</div></st-live>'
    )
    const frame = shadow(live).querySelector('[part="frame"]')
    expect(frame?.classList.contains('no-tabs')).toBe(true)
    expect(shadow(live).querySelector('[part="foot"]')?.hasAttribute('hidden')).toBe(false)
  })

  test('draws the main area for an empty open region before the client knows what is slotted', async () => {
    const live = await mount(
      '<st-live open="side" slots="default"><section>Main</section></st-live>'
    )
    expect(live.open).toBe('side')
    expect(shadow(live).querySelector('[part="body"]')?.classList.contains('open-main')).toBe(true)
  })
})
