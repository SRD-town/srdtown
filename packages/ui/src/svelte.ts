// Svelte needs no wrapper: Svelte 5 sets a custom element's properties and
// listens for its events directly. This entry adds the elements' types to
// Svelte's markup. Import it once for types, and each element for its tag:
//
//   <script>
//     import '@kithtown/ui/search'
//     import type {} from '@kithtown/ui/svelte'
//   </script>
//   <st-search filter results={items} onst-select={e => go(e.detail.result)} />
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import type { HTMLAttributes } from 'svelte/elements'
import type { BackupImporter, StImportErrorEvent } from './backup-tools'
import type { Space, BoxTone } from './box'
import type { ButtonVariant } from './button'
import type {
  CampaignCardAnswerDetail,
  CampaignCardData,
  CampaignCardVariant
} from './campaign-card'
import type { StCountChangeEvent } from './clock'
import type { StCloseEvent } from './dialog'
import type { DiscordReplySample } from './discord-reply'
import type { FieldType } from './field'
import type { StampVariant } from './jrvs-works-stamp'
import type { StInstallEvent } from './install-prompt'
import type { StTickEvent } from './licence-tick'
import type { LiveMode, LiveTab, StLiveOpenEvent } from './live'
import type { NoteTone } from './note'
import type { PackEditorStatus } from './pack-editor'
import type { PageWidth } from './page'
import type { StToggleEvent } from './popover'
import type { ReportQueueData, StModerateEvent } from './report-queue'
import type {
  SearchResult,
  StOptionEvent,
  StSearchEvent,
  StSelectEvent,
  StSubmitEvent
} from './search'
import type { SegmentedOption } from './segmented'
import type { SelectOption } from './select'
import type { ShareChoice, ShareVisibility, StShareChangeEvent } from './share'
import type { SignInPaths, SignInView } from './sign-in'
import type { Stat } from './stat-block'
import type { StateKind } from './state'
import type { StatusTone } from './status'
import type { StTabsChangeEvent } from './tabs'
import type { ThemeChoice, StThemeEvent } from './theme-toggle'
import type { ToasterIcons, ToasterPosition } from './toaster'
import type { TrackShape } from './track'
import type { VisibilityAudience } from './visibility'

/** What every element takes: the attributes any HTML element does. */
type Base = HTMLAttributes<HTMLElement>

declare module 'svelte/elements' {
  interface SvelteHTMLElements {
    'st-account-menu': Base & {
      readonly name?: string
      readonly avatar?: string
      readonly 'sign-in-href'?: string
      readonly 'sign-in-label'?: string
      readonly 'sign-up-href'?: string
      readonly 'sign-up-label'?: string
      readonly 'sign-out-href'?: string
      readonly 'sign-out-label'?: string
      readonly unavailable?: boolean
      readonly 'unavailable-label'?: string
      readonly open?: boolean
      /** A menu of the site's own trigger (slot `trigger`) and `role="menuitem"` rows. */
      readonly native?: boolean
      /** The menu's name, in `native`. */
      readonly label?: string
      /** The menu opened or closed (`native`). */
      readonly 'onst-toggle'?: (event: CustomEvent<{ readonly open: boolean }>) => void
      /** Before sign-out POSTs; cancel it to sign out yourself and stay on the page. */
      readonly 'onst-sign-out'?: (event: CustomEvent<Record<string, never>>) => void
    }
    'st-backup-tools': Base & {
      readonly noun?: string
      readonly count?: number
      readonly large?: boolean
      readonly failed?: string
      readonly importer?: BackupImporter
      readonly 'onst-export'?: (event: CustomEvent<null>) => void
      readonly 'onst-import-error'?: (event: StImportErrorEvent) => void
    }
    'st-box': Base & {
      readonly label?: string
      readonly tone?: BoxTone
      readonly pad?: Space
      readonly flush?: boolean
      readonly native?: boolean
    }
    'st-button': Base & {
      readonly variant?: ButtonVariant
      readonly size?: 'md' | 'sm'
      readonly type?: 'button' | 'submit' | 'reset'
      readonly href?: string
      readonly target?: string
      readonly rel?: string
      readonly toggle?: boolean
      readonly pressed?: boolean
      readonly disabled?: boolean
      readonly busy?: boolean
      readonly label?: string
      /** The control is the native <button> or <a> passed as the child. */
      readonly native?: boolean
      readonly onclick?: (event: MouseEvent) => void
    }
    'st-campaign-card': Base & {
      readonly campaign?: CampaignCardData
      readonly variant?: CampaignCardVariant
      readonly href?: string
      readonly target?: string
      readonly 'open-label'?: string
      readonly 'running-label'?: string
      readonly 'forming-label'?: string
      readonly 'next-label'?: string
      readonly 'seat-label'?: string
      readonly 'seats-label'?: string
      readonly 'full-label'?: string
      readonly 'by-label'?: string
      readonly closed?: boolean
      readonly 'session-label'?: string
      readonly 'nothing-label'?: string
      readonly 'set-up-label'?: string
      readonly 'who-label'?: string
      readonly 'answer-label'?: string
      readonly 'in-label'?: string
      readonly 'maybe-label'?: string
      readonly 'out-label'?: string
      readonly 'channel-label'?: string
      readonly 'channel-open-label'?: string
      readonly 'channel-name-label'?: string
      readonly 'no-channel-label'?: string
      readonly 'coming-label'?: string
      readonly 'recap-label'?: string
      readonly 'kith-label'?: string
      readonly 'schedule-label'?: string
      readonly 'expand-label'?: string
      readonly 'collapse-label'?: string
      /** Member variant: the reader picked an answer; save it and hand back `campaign` with it. */
      readonly 'onst-answer'?: (event: CustomEvent<CampaignCardAnswerDetail>) => void
      /** Member variant: opened or closed. */
      readonly 'onst-toggle'?: (event: CustomEvent<{ readonly open: boolean }>) => void
    }
    'st-campaign-head': Base & {
      readonly heading?: string
    }
    'st-campaign': Base & {
      readonly 'rail-label'?: string
    }
    'st-checkbox': Base & {
      readonly checked?: boolean
      readonly disabled?: boolean
      readonly name?: string
      readonly value?: string
      readonly required?: boolean
      readonly native?: boolean
      /** Its name when it has no words. */
      readonly 'aria-label'?: string
      readonly oninput?: (event: Event) => void
      readonly onchange?: (event: Event) => void
    }
    'st-citation': Base & {
      readonly book?: string
      readonly page?: number
      readonly href?: string
      readonly printings?: number
      readonly separator?: string
    }
    'st-clock': Base & {
      readonly value?: number
      readonly segments?: number
      readonly label?: string
      readonly 'value-text'?: string
      readonly editable?: boolean
      readonly 'onst-change'?: (event: StCountChangeEvent) => void
    }
    'st-cluster': Base & {
      readonly gap?: Space
      readonly justify?: 'start' | 'center' | 'end' | 'between'
      readonly align?: 'center' | 'start' | 'baseline'
      readonly nowrap?: boolean
    }
    'st-confirm': Base & {
      readonly open?: boolean
      readonly heading?: string
      readonly message?: string
      readonly 'confirm-label'?: string
      readonly 'cancel-label'?: string
      readonly danger?: boolean
      readonly 'onst-confirm'?: (event: CustomEvent<null>) => void
      readonly 'onst-cancel'?: (event: CustomEvent<null>) => void
    }
    'st-data-table': Base
    'st-dialog': Base & {
      readonly open?: boolean
      readonly heading?: string
      readonly size?: 'default' | 'wide'
      readonly 'close-label'?: string
      readonly native?: boolean
      readonly alert?: boolean
      readonly contained?: boolean
      readonly initialFocus?: HTMLElement | null
      readonly returnFocus?: HTMLElement | null
      readonly 'onst-close'?: (event: StCloseEvent) => void
    }
    'st-discord-reply': Base & {
      readonly reply?: DiscordReplySample
      readonly label?: string
      readonly author?: string
      readonly avatar?: string
      readonly tag?: string
    }
    'st-entity-card': Base & {
      readonly name?: string
      readonly kicker?: string
      readonly href?: string
      readonly open?: boolean
      readonly 'link-label'?: string
      readonly expandable?: boolean
      readonly 'onst-toggle'?: (event: CustomEvent<{ readonly open: boolean }>) => void
    }
    'st-feed': Base & {
      readonly label?: string
    }
    'st-field': Base & {
      readonly label?: string
      readonly name?: string
      readonly value?: string
      readonly type?: FieldType
      readonly placeholder?: string
      readonly hint?: string
      readonly error?: string
      readonly required?: boolean
      readonly disabled?: boolean
      readonly multiline?: boolean
      readonly autocomplete?: string
      readonly native?: boolean
      readonly oninput?: (event: Event) => void
      readonly onchange?: (event: Event) => void
    }
    'st-footer': Base & {
      readonly label?: string
      readonly stamp?: StampVariant
      readonly 'stamp-target'?: string
    }
    'st-grid': Base & {
      readonly gap?: Space
      readonly min?: 'narrow' | 'wide'
    }
    'st-inbox-item': Base & {
      readonly heading?: string
      readonly time?: string
      readonly datetime?: string
    }
    'st-install-prompt': Base & {
      /** The site's own button, the element's child, is the control. */
      readonly native?: boolean
      readonly 'onst-install'?: (event: StInstallEvent) => void
    }
    'st-jrvs-works-stamp': Base & {
      readonly href?: string
      readonly target?: string
      readonly variant?: StampVariant
    }
    'st-kithtown-stamp': Base & {
      readonly href?: string
      readonly target?: string
      readonly 'mark-only'?: boolean
    }
    'st-licence-tick': Base & {
      readonly licence?: string
      readonly checked?: boolean
      readonly disabled?: boolean
      readonly 'onst-tick'?: (event: StTickEvent) => void
    }
    'st-live': Base & {
      readonly open?: LiveTab
      readonly mode?: LiveMode
      readonly 'main-label'?: string
      readonly 'side-label'?: string
      readonly 'bottom-label'?: string
      readonly 'tabs-label'?: string
      readonly 'tab-order'?: string
      readonly waiting?: string
      readonly 'waiting-label'?: string
      readonly 'onst-live-open'?: (event: StLiveOpenEvent) => void
    }
    'st-managed-by': Base & {
      readonly name?: string
      readonly href?: string
      readonly target?: string
    }
    'st-managed-panel': Base & {
      readonly heading?: string
      readonly href?: string
      readonly target?: string
      readonly when?: string
      readonly datetime?: string
    }
    'st-month': Base & {
      readonly month?: string
      readonly today?: string
      readonly 'week-start'?: 0 | 1
      readonly locale?: string
      readonly heading?: string
    }
    'st-note': Base & {
      readonly tone?: NoteTone
      readonly heading?: string
      readonly inline?: boolean
      readonly href?: string
    }
    'st-offline-banner': Base
    'st-pack-editor': Base & {
      readonly status?: PackEditorStatus
      readonly refusals?: readonly string[]
    }
    'st-page': Base & {
      readonly width?: PageWidth
    }
    'st-popover': Base & {
      readonly open?: boolean
      readonly side?: 'bottom' | 'top'
      readonly align?: 'start' | 'center' | 'end'
      readonly offset?: number
      readonly hover?: boolean
      readonly arrow?: boolean
      readonly label?: string
      readonly 'onst-toggle'?: (event: StToggleEvent) => void
    }
    'st-prose': Base
    'st-radio-group': Base & {
      readonly name?: string
      readonly value?: string
      readonly label?: string
      readonly required?: boolean
      readonly disabled?: boolean
      readonly inline?: boolean
      readonly 'aria-label'?: string
      readonly oninput?: (event: Event) => void
      readonly onchange?: (event: Event) => void
    }
    'st-radio': Base & {
      readonly value?: string
      readonly checked?: boolean
      readonly disabled?: boolean
      readonly native?: boolean
      /** Its name when it has no words. */
      readonly 'aria-label'?: string
      /** A radio outside a group: it checked itself. */
      readonly oninput?: (event: Event) => void
      readonly onchange?: (event: Event) => void
    }
    'st-report-queue': Base & {
      readonly queue?: ReportQueueData
      readonly noun?: string
      readonly busy?: string
      readonly 'onst-moderate'?: (event: StModerateEvent) => void
    }
    'st-search': Base & {
      readonly label?: string
      readonly placeholder?: string
      readonly query?: string
      readonly results?: readonly SearchResult[]
      readonly filter?: boolean
      readonly autoactive?: boolean
      /** The children are the field and the list; the element drives them. */
      readonly own?: boolean
      readonly variant?: 'inline' | 'hero'
      readonly 'empty-label'?: string
      readonly 'onst-search'?: (event: StSearchEvent) => void
      readonly 'onst-select'?: (event: StSelectEvent) => void
      readonly 'onst-submit'?: (event: StSubmitEvent) => void
      readonly 'onst-option'?: (event: StOptionEvent) => void
    }
    'st-seat': Base & {
      readonly name?: string
      readonly player?: string
      readonly detail?: string
      readonly you?: boolean
      readonly away?: boolean
      readonly 'you-label'?: string
      readonly 'away-label'?: string
    }
    'st-segmented': Base & {
      readonly options?: readonly SegmentedOption[]
      readonly value?: string
      readonly multiple?: boolean
      readonly values?: readonly string[]
      readonly fill?: boolean
      readonly wrap?: boolean
      readonly label?: string
      readonly name?: string
      readonly disabled?: boolean
      readonly onchange?: (event: Event) => void
    }
    'st-select': Base & {
      readonly label?: string
      readonly name?: string
      readonly value?: string
      readonly options?: readonly SelectOption[]
      readonly placeholder?: string
      readonly hint?: string
      readonly error?: string
      readonly required?: boolean
      readonly disabled?: boolean
      readonly native?: boolean
      readonly onchange?: (event: Event) => void
    }
    'st-share': Base & {
      readonly value?: ShareVisibility | ''
      readonly choices?: readonly ShareChoice[]
      readonly url?: string
      readonly name?: string
      readonly disabled?: boolean
      readonly 'link-value'?: ShareVisibility
      readonly legend?: string
      readonly 'url-label'?: string
      readonly 'copy-label'?: string
      readonly 'copy-text'?: string
      readonly 'copied-text'?: string
      readonly 'copy-failed'?: string
      readonly writeText?: (text: string) => Promise<void>
      readonly 'onst-change'?: (event: StShareChangeEvent) => void
    }
    'st-sheet-columns': Base
    'st-sheet': Base & {
      readonly 'rail-label'?: string
    }
    'st-sign-in': Base & {
      readonly view?: SignInView
      readonly methods?: string
      readonly site?: string
      /** Whose account this is, where it is not this site's own: `Kith.town`. */
      readonly account?: string
      readonly sites?: Readonly<Record<string, string>>
      readonly to?: string
      readonly token?: string
      readonly 'sign-in-href'?: string
      readonly 'sign-up-href'?: string
      readonly 'forgot-href'?: string
      readonly 'cookie-prefix'?: string
      readonly paths?: Partial<SignInPaths>
      /** Before it goes to `to` after a sign-in; cancel it to go yourself. */
      readonly 'onst-signed-in'?: (event: CustomEvent<{ readonly to: string }>) => void
    }
    'st-stack': Base & {
      readonly gap?: Space
      readonly align?: 'start' | 'center' | 'end'
    }
    'st-stat-block': Base & {
      readonly stats?: readonly Stat[]
      readonly label?: string
      readonly inline?: boolean
    }
    'st-stat-row': Base & {
      readonly label?: string
      readonly tiles?: boolean
    }
    'st-state': Base & {
      readonly kind?: StateKind
      /** An empty heading draws none: the site titles the state itself. */
      readonly heading?: string
      readonly message?: string
      readonly compact?: boolean
    }
    'st-status': Base & {
      readonly tone?: StatusTone
    }
    'st-switch': Base & {
      readonly checked?: boolean
      readonly disabled?: boolean
      readonly name?: string
      readonly value?: string
      readonly onchange?: (event: Event) => void
    }
    'st-tab-list': Base & {
      readonly label?: string
    }
    'st-tab-panel': Base & {
      readonly label?: string
      readonly selected?: boolean
    }
    'st-tab': Base & {
      readonly selected?: boolean
    }
    'st-tabs': Base & {
      readonly selected?: number
      readonly label?: string
      readonly 'onst-change'?: (event: StTabsChangeEvent) => void
    }
    'st-theme-toggle': Base & {
      readonly 'storage-key'?: string
      readonly fallback?: ThemeChoice
      readonly 'light-color'?: string
      readonly 'dark-color'?: string
      readonly 'onst-theme'?: (event: StThemeEvent) => void
    }
    'st-tip-jar': Base & {
      readonly href?: string
      readonly label?: string
      readonly target?: string
    }
    'st-toaster': Base & {
      readonly 'close-label'?: string
      readonly position?: ToasterPosition
      readonly icons?: ToasterIcons
      readonly label?: string
    }
    'st-tooltip': Base & {
      readonly text?: string
      readonly placement?: 'top' | 'bottom'
      readonly delay?: number
    }
    'st-track': Base & {
      readonly value?: number
      readonly max?: number
      readonly label?: string
      readonly 'value-text'?: string
      readonly shape?: TrackShape
      readonly editable?: boolean
      readonly 'onst-change'?: (event: StCountChangeEvent) => void
    }
    'st-visibility': Base & {
      readonly audience?: VisibilityAudience
    }
  }
}
