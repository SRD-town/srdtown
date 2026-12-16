import { afterEach, describe, expect, test } from 'bun:test'
import type { LitElement } from 'lit'
import '../src/licence-tick'
import '../src/pack-editor'
import '../src/report-queue'
import type { StModerateEvent, StReportQueue } from '../src/report-queue'
import type { StTickEvent } from '../src/licence-tick'
import type { StPackEditor } from '../src/pack-editor'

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

describe('st-licence-tick', () => {
  test('words the tick with its licence and reports a press', async () => {
    const tick = await mount('<st-licence-tick licence="CC BY 4.0"></st-licence-tick>')
    const root = shadow(tick)
    expect(root.textContent).toContain(
      'I made this, or have the right to share it, under CC BY 4.0.'
    )
    const seen: boolean[] = []
    tick.addEventListener('st-tick', event => seen.push((event as StTickEvent).detail.checked))
    root.querySelector('input')?.click()
    await tick.updateComplete
    expect(seen).toEqual([true])
    expect(tick.hasAttribute('checked')).toBe(true)
    tick.removeAttribute('licence')
    await tick.updateComplete
    expect(root.textContent).toContain('I made this, or have the right to share it.')
  })
})

describe('st-report-queue', () => {
  const item = {
    id: 'p-1',
    name: 'Lantern Wardens',
    madeBy: 'Wick',
    reportCount: 2,
    reasons: ['copied', 'rude'],
    hiddenAt: null
  }

  test('says when nothing is reported or hidden, in the site’s noun', async () => {
    const queue = await mount('<st-report-queue noun="pattern"></st-report-queue>')
    expect(shadow(queue).textContent).toContain('No pattern is reported.')
    expect(shadow(queue).textContent).toContain('No pattern is hidden.')
  })

  test('lists reports with reasons and asks the site to act', async () => {
    const queue = await mount<StReportQueue>('<st-report-queue></st-report-queue>')
    queue.queue = { reported: [item], hidden: [{ ...item, id: 'p-2', reasons: [], hiddenAt: 5 }] }
    await queue.updateComplete
    const root = shadow(queue)
    expect(root.textContent).toContain('2 reports')
    expect([...root.querySelectorAll('.reasons li')].map(li => li.textContent)).toEqual([
      'copied',
      'rude'
    ])
    const asked: string[] = []
    queue.addEventListener('st-moderate', event => {
      const { id, action } = (event as StModerateEvent).detail
      asked.push(`${action}:${id}`)
    })
    for (const button of root.querySelectorAll('st-button')) (button as HTMLElement).click()
    expect(asked).toEqual(['hide:p-1', 'dismiss:p-1', 'show:p-2'])

    queue.queue = undefined
    await queue.updateComplete
    expect(root.textContent).toContain('No pack is reported.')
    queue.queue = { reported: [item], hidden: [] }
    queue.busy = 'p-1'
    await queue.updateComplete
    expect(root.querySelector('st-button')?.hasAttribute('disabled')).toBe(true)
    ;(root.querySelector('st-button') as HTMLElement).click()
    expect(asked).toEqual(['hide:p-1', 'dismiss:p-1', 'show:p-2'])
    queue.removeAttribute('noun')
    queue.queue = undefined
    await queue.updateComplete
    expect(root.textContent).toContain('No pack is hidden.')
  })
})

describe('st-pack-editor', () => {
  test('shows its status and why the pack cannot be listed yet', async () => {
    const editor = await mount<StPackEditor>(
      '<st-pack-editor status="unsaved"><h1 slot="heading">Pack</h1><section>Playbooks</section></st-pack-editor>'
    )
    const root = shadow(editor)
    expect(root.querySelector('[part="status"]')?.textContent).toBe('Unsaved changes')
    expect(root.querySelector('[part="refusals"]')).toBeNull()
    editor.refusals = ['Give it a name']
    await editor.updateComplete
    expect(root.querySelector('[part="refusals"]')?.textContent).toContain('Give it a name')
    editor.removeAttribute('status')
    await editor.updateComplete
    expect(root.querySelector('[part="status"]')).toBeNull()
    editor.refusals = undefined
    await editor.updateComplete
    expect(root.querySelector('[part="refusals"]')).toBeNull()
    for (const name of ['heading', 'meta', 'licence', 'actions']) {
      expect(root.querySelector(`slot[name="${name}"]`)).not.toBeNull()
    }
  })
})
