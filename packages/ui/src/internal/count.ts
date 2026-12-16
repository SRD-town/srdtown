// The shared behaviour of the kit's counted marks (`st-track`, `st-clock`): a
// value from 0 to a most, shown as marks, that a site may let the reader set.
// Editable, the element is a slider: arrow keys step it, Home and End empty and
// fill it, and pressing a mark sets the value to it (pressing the last marked
// one clears it). Each change fires `st-change` with `{ value }` on the element
// itself (it does not bubble), cancelable: a
// page that keeps the value itself (a room the whole table shares) cancels it
// and writes `value` back once its own state moves.
import { emit } from './element'

/** What `st-change` carries for a counted element: the value asked for. */
export type StCountChangeEvent = CustomEvent<{ value: number }>

/** The value a press on mark `index` (from 0) asks for. */
export function pressed(value: number, index: number): number {
  return value === index + 1 ? index : index + 1
}

/** The value a key asks for, or undefined for a key the slider does not take. */
export function keyed(value: number, most: number, key: string): number | undefined {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return Math.min(most, value + 1)
    case 'ArrowLeft':
    case 'ArrowDown':
      return Math.max(0, value - 1)
    case 'Home':
      return 0
    case 'End':
      return most
    default:
      return undefined
  }
}

/** Clamps a value to 0..most, whole. */
export function clamp(value: number, most: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(Math.max(0, Math.round(value)), Math.max(0, most))
}

/** Asks for a new value: fires `st-change`, and keeps it unless the page cancels. */
export function change(host: HTMLElement & { value: number }, next: number): void {
  if (next === host.value) return
  // One element's own state: it does not bubble, so a tab set or a form around
  // it that also listens for `st-change` never hears it.
  if (emit(host, 'st-change', { value: next }, true, false)) host.value = next
}
