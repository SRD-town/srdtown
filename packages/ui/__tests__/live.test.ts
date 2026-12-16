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
    const side = shadow(live).querySelector<HTMLButtonElement>('[data-value="side"]')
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
    const dot = shadow(live).querySelector('[data-value="bottom"] [part="dot"]')
    expect(dot?.getAttribute('aria-label')).toBe('New roll')
    expect(shadow(live).querySelector('[data-value="side"] [part="dot"]')).toBeNull()
  })

  test('shows the main area for an unknown tab', async () => {
    const live = await mount(FULL.replace('<st-live ', '<st-live open="nowhere" '))
    await live.updateComplete
    expect(shadow(live).querySelector('[part="body"]')?.classList.contains('open-main')).toBe(true)
    expect(shadow(live).querySelector('[data-value="main"]')?.getAttribute('aria-selected')).toBe(
      'true'
    )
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

const PANES =
  '<st-live tab-order="act units crew feed" waiting="feed">' +
  '<section>Act</section>' +
  '<section slot="side" data-live-tab="Units" data-live-name="units">Units</section>' +
  '<section slot="bottom" data-live-tab="Crew" data-live-name="crew">Crew</section>' +
  '<section slot="bottom" data-live-tab="Feed" data-live-name="feed">Feed</section>' +
  '</st-live>'

describe('st-live, panes', () => {
  test('gives each pane its own tab, in the order asked, a waiting one dotted', async () => {
    const live = await mount(
      PANES.replace(
        '<section>Act</section>',
        '<section data-live-tab="Act" data-live-name="act">Act</section>'
      )
    )
    const tabs = [...shadow(live).querySelectorAll('[role="tab"]')]
    expect(tabs.map(tab => tab.textContent?.trim())).toEqual(['Act', 'Units', 'Crew', 'Feed'])
    expect(shadow(live).querySelector('[data-value="feed"] [part="dot"]')).not.toBeNull()
    expect(shadow(live).querySelector('[data-value="act"]')?.getAttribute('aria-selected')).toBe(
      'true'
    )
  })

  test('opening a pane shows its region and marks it the open one', async () => {
    const live = await mount(PANES)
    const heard: string[] = []
    live.addEventListener('st-live-open', event =>
      heard.push((event as StLiveOpenEvent).detail.open)
    )
    shadow(live).querySelector<HTMLButtonElement>('[data-value="feed"]')?.click()
    await live.updateComplete
    expect(live.open).toBe('feed')
    expect(heard).toEqual(['feed'])
    expect(shadow(live).querySelector('[part="body"]')?.classList.contains('open-bottom')).toBe(
      true
    )
    const [crew, feed] = [...live.querySelectorAll('[slot="bottom"]')]
    expect(feed?.hasAttribute('data-live-open')).toBe(true)
    expect(crew?.hasAttribute('data-live-open')).toBe(false)
    // Narrow (the test page has no width): the other pane is shut.
    expect(crew?.hasAttribute('data-live-shut')).toBe(true)
    expect(feed?.hasAttribute('data-live-shut')).toBe(false)
  })

  test('a region named as open opens its first pane', async () => {
    const live = await mount(PANES.replace('<st-live ', '<st-live open="bottom" '))
    expect(shadow(live).querySelector('[data-value="crew"]')?.getAttribute('aria-selected')).toBe(
      'true'
    )
  })

  test('arrow keys move across panes', async () => {
    const live = await mount(PANES)
    shadow(live)
      .querySelector('[data-value="main"]')
      ?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
      )
    await live.updateComplete
    expect(live.open).toBe('units')
  })

  test('finds panes inside the Astro wrapper, and marks one a framework put back', async () => {
    const live = await mount(
      '<st-live><section>Act</section><div slot="bottom" data-st-live-wrap>' +
        '<section data-live-tab="Crew">Crew</section><section data-live-tab="Feed">Feed</section></div></st-live>'
    )
    const values = [...shadow(live).querySelectorAll('[role="tab"]')].map(tab =>
      tab.getAttribute('data-value')
    )
    expect(values).toEqual(['main', 'Crew', 'Feed'])
    live.open = 'Feed'
    await live.updateComplete
    const wrap = live.querySelector('[data-st-live-wrap]') as Element
    const again = document.createElement('section')
    again.setAttribute('data-live-tab', 'Feed')
    wrap.lastElementChild?.replaceWith(again)
    await new Promise(resolve => setTimeout(resolve, 0))
    await live.updateComplete
    expect(again.hasAttribute('data-live-open')).toBe(true)
    expect(wrap.firstElementChild?.hasAttribute('data-live-shut')).toBe(true)
  })

  test('leaves a data-live-tab child of another slot alone', async () => {
    const live = await mount(
      '<st-live><section>Act</section><div slot="focus" data-live-tab="Dice">Dice</div></st-live>'
    )
    expect(shadow(live).querySelectorAll('[role="tab"]').length).toBe(1)
    expect(live.querySelector('[slot="focus"]')?.hasAttribute('data-live-shut')).toBe(false)
  })

  test('a child that stops being a pane is never left shut', async () => {
    const live = await mount(PANES)
    const [crew, feed] = [...live.querySelectorAll('[slot="bottom"]')]
    live.open = 'crew'
    await live.updateComplete
    expect(feed?.hasAttribute('data-live-shut')).toBe(true)
    feed?.removeAttribute('data-live-tab')
    await new Promise(resolve => setTimeout(resolve, 0))
    await live.updateComplete
    expect(feed?.hasAttribute('data-live-shut')).toBe(false)
    expect(crew?.hasAttribute('data-live-open')).toBe(true)
  })

  test("a site's own tab row stands in the kit's, and its open value still picks the pane", async () => {
    const live = await mount(
      PANES.replace('<st-live ', '<st-live open="feed" ').replace(
        '</st-live>',
        '<nav slot="tabs"><button>Feed</button></nav></st-live>'
      )
    )
    const root = shadow(live)
    expect(root.querySelectorAll('[role="tab"]').length).toBe(0)
    expect(root.querySelector('[part="tabs"] slot[name="tabs"]')).not.toBeNull()
    expect(root.querySelector('[part="tabs"]')?.hasAttribute('hidden')).toBe(false)
    expect(root.querySelector('[part="bottom"]')?.hasAttribute('role')).toBe(false)
    expect(live.querySelector('[data-live-name="crew"]')?.hasAttribute('data-live-shut')).toBe(true)
  })
})

describe('st-live on paper', () => {
  test('prints every region whole, with no tab row', async () => {
    const live = await mount(FULL)
    const styles = [(live.constructor as typeof StLive).styles]
      .flat(Number.POSITIVE_INFINITY)
      .map(s => String((s as { cssText?: string }).cssText ?? ''))
      .join('\n')
    expect(styles).toContain('@media print')
  })
})

describe('st-live in a frame with insets', () => {
  test('keeps the whole frame clear of the insets a site names', async () => {
    const live = await mount(FULL)
    const styles = [(live.constructor as typeof StLive).styles]
      .flat(Number.POSITIVE_INFINITY)
      .map(s => String((s as { cssText?: string }).cssText ?? ''))
      .join('\n')
    for (const edge of ['top', 'right', 'bottom', 'left'])
      expect(styles).toContain(`var(--st-live-inset-${edge}, 0px)`)
  })
})
