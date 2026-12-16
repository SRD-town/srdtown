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

  test('only the member variant shows the member slot', async () => {
    const card = await mount(GAME)
    expect(root(card).querySelector('slot[name="member"]')).toBeNull()
    const member = await mount(GAME, 'variant="member"')
    expect(root(member).querySelector('slot[name="member"]')).not.toBeNull()
  })

  test('renders on the server from the campaign as JSON', async () => {
    const html = await renderElement('st-campaign-card', { campaign: JSON.stringify(GAME) })
    expect(html).toContain('The Salt Road')
    expect(html).toContain('2 seats open')
  })
})
