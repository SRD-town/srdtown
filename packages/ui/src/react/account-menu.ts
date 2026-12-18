// <AccountMenu>: <st-account-menu> for React. Props are the element's properties; see ../account-menu.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import '../account-menu'

export interface AccountMenuProps {
  readonly name?: string | undefined
  readonly avatar?: string | undefined
  readonly signInHref?: string | undefined
  readonly signInLabel?: string | undefined
  readonly signUpHref?: string | undefined
  readonly signUpLabel?: string | undefined
  readonly signOutHref?: string | undefined
  readonly signOutLabel?: string | undefined
  readonly unavailable?: boolean | undefined
  readonly unavailableLabel?: string | undefined
  readonly open?: boolean | undefined
  /** A menu of the site's own trigger (slot `trigger`) and `role="menuitem"` rows. */
  readonly native?: boolean | undefined
  /** The menu's name, in `native`. */
  readonly label?: string | undefined
  /** The menu opened or closed (`native`). */
  readonly onStToggle?: ((event: CustomEvent<{ readonly open: boolean }>) => void) | undefined
  /** Before sign-out POSTs; cancel it to sign out yourself and stay on the page. */
  readonly onStSignOut?: ((event: CustomEvent<Record<string, never>>) => void) | undefined
}

export const AccountMenu: Wrapper<AccountMenuProps> = wrap<AccountMenuProps>('st-account-menu', {
  onStToggle: 'st-toggle',
  onStSignOut: 'st-sign-out'
})
