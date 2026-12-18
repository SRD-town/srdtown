// <InstallPrompt>: <st-install-prompt> for React. Props are the element's properties; see ../install-prompt.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { StInstallEvent } from '../install-prompt'
import '../install-prompt'

export type { StInstallEvent } from '../install-prompt'

export interface InstallPromptProps {
  /** The site's own button, the element's child, is the control. */
  readonly native?: boolean | undefined
  readonly onStInstall?: ((event: StInstallEvent) => void) | undefined
}

export const InstallPrompt: Wrapper<InstallPromptProps> = wrap<InstallPromptProps>(
  'st-install-prompt',
  {
    onStInstall: 'st-install'
  }
)
