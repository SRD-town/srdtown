// <Button>: <st-button> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { ButtonVariant } from '../button'
import '../button'

export type ButtonProps = {
  readonly variant?: ButtonVariant | undefined
  readonly size?: 'md' | 'sm' | undefined
  readonly type?: 'button' | 'submit' | 'reset' | undefined
  readonly href?: string | undefined
  readonly target?: string | undefined
  readonly rel?: string | undefined
  readonly toggle?: boolean | undefined
  readonly pressed?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly busy?: boolean | undefined
  readonly label?: string | undefined
  /** The control is the native <button> or <a> passed as the child. */
  readonly native?: boolean | undefined
}

export const Button: VueWrapper<ButtonProps> = wrapVue<ButtonProps>('StButton', 'st-button', [
  'variant',
  'size',
  'type',
  'href',
  'target',
  'rel',
  'toggle',
  'pressed',
  'disabled',
  'busy',
  'label',
  'native'
])
