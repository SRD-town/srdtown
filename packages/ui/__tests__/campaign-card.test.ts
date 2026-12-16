import { afterEach, describe, expect, test } from 'bun:test'
import type { CampaignCardData, StCampaignCard } from '../src/campaign-card'
import '../src/campaign-card'
import { renderElement } from '../src/ssr'

afterEach(() => {
  document.body.replaceChildren()
})

// An invented campaign: tests use invented games only.
const GAME: CampaignCardData = {
  slug: 'the-salt-road',
  name: 'The Salt Road',
  state: 'FORMING',
  open: true,
  system: 'Mech Game',
  tagline: 'A scrap caravan crosses the wastes.',
  description: 'A longer pitch.',
  url: 'https://kith.town/games/the-salt-road',
  imageUrl: null,
  logoUrl: null,
  next: null,
  players: 3,
  capacity: 5
}

// The same campaign as one of its players sees it.
const MEMBER: CampaignCardData = {
  ...GAME,
  state: 'RUNNING',
  open: false,
  next: Date.UTC(2026, 11, 18, 23) / 1000,
  role: 'player',
  session: 12,
  attendance: [
    { name: 'Ada Grey', answer: 'in' },
    { name: 'rook', answer: 'in' },
    { name: 'Tam  Underhill', answer: 'maybe' },
    { name: 'Bo Orr', answer: null }
  ],
  answer: 'in',
  channel: { name: 'salt-road', server: 'Caravan Club', url: 'https://discord.com/channels/1/2' },
  upcoming: [Date.UTC(2027, 0, 1, 23) / 1000, Date.UTC(2027, 0, 8, 23) / 1000],
  recap: { session: 11, text: 'We crossed the glass.' }
}

async function mount(campaign: CampaignCardData | undefined, attrs = ''): Promise<StCampaignCard> {
  document.body.innerHTML = `<st-campaign-card ${attrs}></st-campaign-card>`
  const card = document.body.firstElementChild as StCampaignCard
  card.campaign = campaign
  await card.updateComplete
  return card
}

const root = (card: Element): ShadowRoot => {
  if (card.shadowRoot === null) throw new Error('no shadow root')
  return card.shadowRoot
}

describe('st-campaign-card', () => {
  test('draws nothing without a campaign', async () => {
    const card = await mount(undefined)
    expect(root(card).querySelector('a')).toBeNull()
  })

  test('links the whole card to the campaign, with its name, line and game', async () => {
    const card = await mount(GAME)
    const link = root(card).querySelector('a')
    expect(link?.getAttribute('href')).toBe(GAME.url)
    expect(root(card).querySelector('h3')?.textContent).toBe('The Salt Road')
    expect(root(card).querySelector('.line')?.textContent).toBe(
      'A scrap caravan crosses the wastes.'
    )
    expect(root(card).querySelector('.system')?.textContent).toBe('Mech Game')
    expect(root(card).querySelector('.crest')?.textContent?.trim()).toBe('T')
  })

  test('signing up: the open tag and the seats left, as squares', async () => {
    const card = await mount(GAME)
    expect(root(card).querySelector('.state.open')?.textContent).toBe('Signing up')
    expect(root(card).querySelectorAll('.seats i')).toHaveLength(5)
    expect(root(card).querySelectorAll('.seats i.empty')).toHaveLength(2)
    expect(root(card).querySelector('footer')?.textContent).toContain('2 seats open')
  })

  test("one seat, a full table and the site's own words", async () => {
    const one = await mount({ ...GAME, players: 4 }, 'seat-label="place left"')
    expect(root(one).querySelector('footer')?.textContent).toContain('1 place left')
    const full = await mount({ ...GAME, players: 5 })
    expect(root(full).querySelector('footer')?.textContent).toContain('Table full')
  })

  test('running: when it meets next, and the description when there is no tagline', async () => {
    const card = await mount({
      ...GAME,
      state: 'RUNNING',
      open: false,
      tagline: null,
      next: Date.UTC(2026, 11, 18, 23) / 1000
    })
    expect(root(card).querySelector('.state')?.textContent).toBe('Running')
    expect(root(card).querySelector('[part="next"]')?.textContent).toContain('Next game')
    expect(root(card).querySelector('.line')?.textContent).toBe('A longer pitch.')
    expect(root(card).querySelector('.seats')).toBeNull()
    const forming = await mount({ ...GAME, open: false })
    expect(root(forming).querySelector('.state')?.textContent).toBe('Starting soon')
  })

  test('keeps an art URL as given, escapes nothing but what ends its CSS string', async () => {
    const card = await mount({ ...GAME, imageUrl: 'https://art.example/salt%20road.png?a="b"' })
    const style = root(card).querySelector('.art')?.getAttribute('style') ?? ''
    expect(style).toContain('salt%20road.png')
    expect(style).not.toContain('%2520')
    expect(style).toContain('\\22 b\\22 ')
  })

  test('opens elsewhere with a safe rel when given a target', async () => {
    const card = await mount(GAME, 'target="_blank"')
    const link = root(card).querySelector('a')
    expect(link?.getAttribute('target')).toBe('_blank')
    expect(link?.getAttribute('rel')).toContain('noopener')
  })

  test('links nowhere rather than to a javascript: address', async () => {
    const card = await mount({ ...GAME, url: 'javascript:alert(1)' })
    expect(root(card).querySelector('a')?.hasAttribute('href')).toBe(false)
  })

  test('the public card has no member slot', async () => {
    const card = await mount(GAME)
    expect(root(card).querySelector('slot[name="member"]')).toBeNull()
  })

  test('member: a panel, not a link, with the next session, who is coming and the answers', async () => {
    const card = await mount(MEMBER, 'variant="member"')
    const shadow = root(card)
    expect(shadow.querySelector('section')).not.toBeNull()
    expect(shadow.querySelector('a:not(.go):not([target="_blank"])')).toBeNull()
    expect(shadow.querySelector('.table')?.textContent).toBe('The Salt Road')
    expect(shadow.querySelector('[part="next"]')?.textContent).toContain('Session 12')
    expect(shadow.querySelector('[part="next"]')?.textContent).toContain('2 in, 1 maybe')
    const dots = [...shadow.querySelectorAll('.who li')].map(li => [
      li.className,
      li.textContent?.trim()
    ])
    expect(dots).toEqual([
      ['in', 'AG'],
      ['in', 'R'],
      ['maybe', 'TU'],
      ['', 'BO']
    ])
    const pressed = shadow.querySelector('.answers button[aria-pressed="true"]')
    expect(pressed?.textContent?.trim()).toBe('In')
    expect(shadow.querySelector('slot[name="member"]')).not.toBeNull()
    expect(shadow.querySelector('a.go')?.getAttribute('href')).toBe(GAME.url)
    expect(shadow.querySelector('a.go')?.textContent).toContain('Open on Kith.town')
  })

  test('member: the channel, the sessions after it and the last recap', async () => {
    const card = await mount(MEMBER, 'variant="member"')
    const shadow = root(card)
    const channel = shadow.querySelector('[part="channel"]')
    expect(channel?.textContent).toContain('salt-road')
    expect(channel?.textContent).toContain('Caravan Club')
    const open = channel?.querySelector('a')
    expect(open?.getAttribute('href')).toBe('https://discord.com/channels/1/2')
    expect(open?.getAttribute('rel')).toContain('noopener')
    expect(shadow.querySelectorAll('.dates li')).toHaveLength(2)
    expect(shadow.querySelector('[part="recap"] .label')?.textContent).toContain('Session 11')
    expect(shadow.querySelector('.recap')?.textContent).toBe('We crossed the glass.')
  })

  test('member: picking an answer fires st-answer and shows it; cancelling keeps the old one', async () => {
    const card = await mount(MEMBER, 'variant="member"')
    const heard: string[] = []
    card.addEventListener('st-answer', event => {
      heard.push((event as CustomEvent<{ answer: string }>).detail.answer)
    })
    const button = (label: string): HTMLButtonElement => {
      const found = [...root(card).querySelectorAll<HTMLButtonElement>('.answers button')].find(
        b => b.textContent?.trim() === label
      )
      if (!found) throw new Error(`no ${label} button`)
      return found
    }
    button('Maybe').click()
    await card.updateComplete
    expect(heard).toEqual(['maybe'])
    expect(button('Maybe').getAttribute('aria-pressed')).toBe('true')

    const veto = (event: Event): void => event.preventDefault()
    card.addEventListener('st-answer', veto)
    button('Out').click()
    await card.updateComplete
    expect(heard).toEqual(['maybe', 'out'])
    expect(button('Maybe').getAttribute('aria-pressed')).toBe('true')

    // A new campaign is the site's word: its answer replaces the pick.
    card.campaign = { ...MEMBER }
    await card.updateComplete
    expect(button('In').getAttribute('aria-pressed')).toBe('true')

    card.removeEventListener('st-answer', veto)
    card.campaign = { ...MEMBER, answer: 'out' }
    await card.updateComplete
    expect(button('Out').getAttribute('aria-pressed')).toBe('true')
  })

  test('member: no answer buttons when the reader cannot answer', async () => {
    const { answer: _, ...unseated } = MEMBER
    const card = await mount(unseated, 'variant="member"')
    expect(root(card).querySelector('.answers')).toBeNull()
  })

  test('member: folds to its header and one line, and says so', async () => {
    const card = await mount(MEMBER, 'variant="member"')
    const toggles: boolean[] = []
    card.addEventListener('st-toggle', event => {
      toggles.push((event as CustomEvent<{ open: boolean }>).detail.open)
    })
    const toggle = root(card).querySelector<HTMLButtonElement>('.toggle')
    expect(toggle?.getAttribute('aria-expanded')).toBe('true')
    expect(root(card).querySelector('.peek')?.hasAttribute('hidden')).toBe(true)
    toggle?.click()
    await card.updateComplete
    expect(toggles).toEqual([false])
    expect(toggle?.getAttribute('aria-expanded')).toBe('false')
    expect(toggle?.getAttribute('aria-label')).toBe('Show Kith.town')
    expect(root(card).querySelector('.body')?.hasAttribute('hidden')).toBe(true)
    const peek = root(card).querySelector('.peek')
    expect(peek?.hasAttribute('hidden')).toBe(false)
    expect(peek?.textContent).toContain('Next game')
    expect(peek?.querySelector('.chip.in')?.textContent).toBe('In')
    expect(card.hasAttribute('closed')).toBe(true)
  })

  test('member: starts folded when the site says closed, on the server too', async () => {
    const card = await mount(MEMBER, 'variant="member" closed')
    expect(root(card).querySelector('.body')?.hasAttribute('hidden')).toBe(true)
    const html = await renderElement('st-campaign-card', {
      variant: 'member',
      closed: true,
      campaign: JSON.stringify(MEMBER)
    })
    expect(html).toMatch(/class="body"[^>]*hidden/)
    // The server knows no reader's zone: its times are UTC, and say so.
    expect(html).toContain('11:00 PM UTC')
  })

  test('member, for a GM with nothing set up: how to set it up, and the schedule button', async () => {
    const card = await mount(
      { ...GAME, role: 'gm', next: null, channel: null, attendance: [], recap: null },
      'variant="member"'
    )
    const shadow = root(card)
    expect(shadow.querySelector('[part="next"]')?.textContent).toContain('Nothing scheduled yet')
    expect(shadow.querySelector('[part="next"]')?.textContent).toContain('Set its day on Kith')
    expect(shadow.querySelector('[part="channel"]')?.textContent).toContain('No channel yet')
    expect(shadow.querySelector('.answers')).toBeNull()
    expect(shadow.querySelector('[part="recap"]')).toBeNull()
    expect(shadow.querySelector('a.go')?.textContent).toContain('Schedule it on Kith.town')
  })

  test('member: a player sees no set-up words and no empty channel', async () => {
    const card = await mount(
      { ...GAME, role: 'player', next: null, channel: null },
      'variant="member"'
    )
    expect(root(card).querySelector('[part="next"]')?.textContent).not.toContain('Set its day')
    expect(root(card).querySelector('[part="channel"]')).toBeNull()
  })

  test('member: never links a channel to a javascript: address', async () => {
    const card = await mount(
      { ...MEMBER, channel: { name: 'x', url: 'javascript:alert(1)' } },
      'variant="member"'
    )
    expect(root(card).querySelector('[part="channel"] a')).toBeNull()
  })

  test('renders on the server from the campaign as JSON', async () => {
    const html = await renderElement('st-campaign-card', { campaign: JSON.stringify(GAME) })
    expect(html).toContain('The Salt Road')
    expect(html).toContain('2 seats open')
  })
})
