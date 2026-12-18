// <AccountMenu>: <st-account-menu> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../account-menu'

export type AccountMenuProps = {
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
}

export const AccountMenu: VueWrapper<AccountMenuProps> = wrapVue<AccountMenuProps>(
  'StAccountMenu',
  'st-account-menu',
  [
    'name',
    'avatar',
    'signInHref',
    'signInLabel',
    'signUpHref',
    'signUpLabel',
    'signOutHref',
    'signOutLabel',
    'unavailable',
    'unavailableLabel',
    'open',
    'native',
    'label'
  ]
)
