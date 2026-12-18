// <ThemeToggle>: <st-theme-toggle> for React. Props are the element's properties; see ../theme-toggle.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { ThemeChoice, StThemeEvent } from '../theme-toggle'
import '../theme-toggle'

export type { ThemeChoice, StThemeEvent } from '../theme-toggle'

export interface ThemeToggleProps {
  readonly storageKey?: string | undefined
  readonly fallback?: ThemeChoice | undefined
  readonly lightColor?: string | undefined
  readonly darkColor?: string | undefined
  readonly onStTheme?: ((event: StThemeEvent) => void) | undefined
}

export const ThemeToggle: Wrapper<ThemeToggleProps> = wrap<ThemeToggleProps>('st-theme-toggle', {
  onStTheme: 'st-theme'
})
