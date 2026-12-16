import { afterEach, describe, expect, test } from 'bun:test'
import '../src/share'
import type { ShareChoice, StShare, StShareChangeEvent } from '../src/share'

afterEach(() => {
  document.body.replaceChildren()
})

const CHOICES: readonly ShareChoice[] = [
  { value: 'private', label: 'Only me' },
  { value: 'game', label: 'My crew', description: 'Not in a game yet', disabled: true },
  { value: 'link', label: 'Anyone with the link' }
]

async function mount(markup = '<st-share></st-share>'): Promise<StShare> {
  document.body.innerHTML = markup
  const share = document.body.querySelector('st-share') as StShare
  share.choices = CHOICES
  share.name = 'share-test'
  await share.updateComplete
  return share
}

const root = (share: StShare): ShadowRoot => {
  if (share.shadowRoot === null) throw new Error('no shadow root')
  return share.shadowRoot
}

const radio = (share: StShare, value: string): HTMLInputElement => {
  const input = root(share).querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`)
  if (input === null) throw new Error(`no ${value} radio`)
  return input
}

describe('st-share', () => {
  test('draws each answer as a radio under the legend, locked while loading', async () => {
    const share = await mount()
    expect(root(share).querySelector('legend')?.textContent).toBe('Who can see it')
    expect(root(share).querySelectorAll('input[type="radio"]').length).toBe(3)
    expect(root(share).querySelector('fieldset')?.disabled).toBe(true)
    share.value = 'private'
    await share.updateComplete
    expect(root(share).querySelector('fieldset')?.disabled).toBe(false)
    expect(radio(share, 'private').checked).toBe(true)
    expect(radio(share, 'game').disabled).toBe(true)
    expect(root(share).querySelector('[part="description"]')?.textContent).toBe('Not in a game yet')
  })

  test('opens the link answer onto its address and Copy, only with a url', async () => {
    const share = await mount()
    share.value = 'link'
    await share.updateComplete
    expect(root(share).querySelector('[part="frame"]')).toBeNull()
    share.url = 'https://example.test/p/pilot/rook-0a1b2c3d4e5f'
    await share.updateComplete
    const frame = root(share).querySelector('[part="frame"]')
    expect(frame?.querySelector('input[value="link"]')).not.toBeNull()
    expect(frame?.querySelector<HTMLInputElement>('[part="url"]')?.value).toBe(share.url)
    share.value = 'private'
    await share.updateComplete
    expect(root(share).querySelector('[part="frame"]')).toBeNull()
  })

  test('a press fires change and keeps the pressed answer', async () => {
    const share = await mount()
    share.value = 'private'
    await share.updateComplete
    const seen: string[] = []
    share.addEventListener('st-change', event =>
      seen.push((event as StShareChangeEvent).detail.value)
    )
    radio(share, 'link').click()
    await share.updateComplete
    expect(seen).toEqual(['link'])
    expect(share.value as string).toBe('link')
  })

  test('the pressed radio stays the same node when its link opens', async () => {
    const share = await mount()
    share.value = 'private'
    share.url = 'https://example.test/x'
    await share.updateComplete
    const before = radio(share, 'link')
    before.click()
    await share.updateComplete
    expect(root(share).querySelector('[part="frame"]')).not.toBeNull()
    expect(radio(share, 'link')).toBe(before)
    expect(before.closest('label')?.getAttribute('part')).toBe('choice checked open')
    expect(radio(share, 'private').closest('label')?.getAttribute('part')).toBe('choice')
  })

  test('takes choices as a JSON attribute (server rendered)', async () => {
    document.body.innerHTML = `<st-share value="private" choices='${JSON.stringify(CHOICES)}'></st-share>`
    const share = document.body.querySelector('st-share') as StShare
    await share.updateComplete
    expect(share.shadowRoot?.querySelectorAll('input[type="radio"]').length).toBe(3)
  })

  test('a cancelled change keeps an answer the listener set itself', async () => {
    const share = await mount()
    share.value = 'private'
    await share.updateComplete
    share.addEventListener('st-change', event => {
      event.preventDefault()
      share.value = 'game'
    })
    radio(share, 'link').click()
    await share.updateComplete
    expect(share.value as string).toBe('game')
    expect(radio(share, 'game').checked).toBe(true)
    expect(radio(share, 'link').checked).toBe(false)
  })

  test("a slotted control's own change is not the share's", async () => {
    const share = await mount(
      '<st-share value="private"><select><option>A</option></select></st-share>'
    )
    let heard = 0
    share.addEventListener('st-change', () => heard++)
    share.querySelector('select')?.dispatchEvent(new Event('change', { bubbles: true }))
    expect(heard).toBe(0)
  })

  test('a cancelled change puts the answer back', async () => {
    const share = await mount()
    share.value = 'private'
    await share.updateComplete
    share.addEventListener('st-change', event => event.preventDefault())
    radio(share, 'link').click()
    await share.updateComplete
    expect(share.value).toBe('private')
    expect(radio(share, 'link').checked).toBe(false)
    expect(radio(share, 'private').checked).toBe(true)
  })

  test('Copy writes the link and says so; a refusal says to copy by hand', async () => {
    const share = await mount()
    const written: string[] = []
    share.writeText = text => {
      written.push(text)
      return Promise.resolve()
    }
    share.value = 'link'
    share.url = 'https://example.test/x'
    await share.updateComplete
    const copy = root(share).querySelector<HTMLButtonElement>('[part="copy"]')
    expect(copy?.getAttribute('aria-label')).toBe('Copy the link')
    copy?.click()
    await new Promise(resolve => setTimeout(resolve, 0))
    await share.updateComplete
    expect(written).toEqual(['https://example.test/x'])
    expect(copy?.textContent?.trim()).toBe('Copied')
    expect(root(share).querySelector('[role="status"]')?.textContent).toBe('Copied')

    share.writeText = () => Promise.reject(new Error('blocked'))
    copy?.click()
    await new Promise(resolve => setTimeout(resolve, 0))
    await share.updateComplete
    expect(root(share).querySelector('[role="alert"]')?.textContent).toContain('Copying is blocked')
  })

  test('shows the qr slot beside the link only when filled', async () => {
    const share = await mount(
      '<st-share value="link" url="https://example.test/x"><svg slot="qr"></svg></st-share>'
    )
    await new Promise(resolve => setTimeout(resolve, 0))
    await share.updateComplete
    expect(root(share).querySelector('.qr')?.classList.contains('filled')).toBe(true)
  })

  test('takes the site words', async () => {
    const share = await mount(
      '<st-share legend="Sharing" copy-text="Copy link" copy-label="Copy this sheet’s link" value="link" url="https://example.test/x"></st-share>'
    )
    expect(root(share).querySelector('legend')?.textContent).toBe('Sharing')
    const copy = root(share).querySelector('[part="copy"]')
    expect(copy?.textContent?.trim()).toBe('Copy link')
    expect(copy?.getAttribute('aria-label')).toBe('Copy this sheet’s link')
  })
})
