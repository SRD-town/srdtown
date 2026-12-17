// Svelte needs no wrapper: Svelte 5 sets a custom element's properties and
// listens for its events directly. This entry adds the elements' types to
// Svelte's markup. Import it once for types, and each element for its tag:
//
//   <script>
//     import '@kithtown/ui/search'
//     import type {} from '@kithtown/ui/svelte'
//   </script>
//   <st-search filter results={items} onst-select={e => go(e.detail.result)} />
import type { HTMLAttributes } from 'svelte/elements'
import type { Space } from './internal/element'
import type { BoxTone } from './box'
import type { PageWidth } from './page'
import type { ButtonVariant } from './button'
import type { FieldType } from './field'
import type { SelectOption } from './select'
import type { StTabsChangeEvent } from './tabs'
import type { LiveMode, LiveTab, StLiveOpenEvent } from './live'
import type { StCountChangeEvent, TrackShape } from './track'
import type { SegmentedOption } from './segmented'
import type { StCloseEvent } from './dialog'
import type { StToggleEvent } from './popover'
import type { StateKind } from './state'
import type {
  CampaignCardAnswerDetail,
  CampaignCardData,
  CampaignCardVariant
} from './campaign-card'
import type { Stat } from './stat-block'
import type {
  SearchResult,
  StOptionEvent,
  StSearchEvent,
  StSelectEvent,
  StSubmitEvent
} from './search'
import type { NoteTone } from './note'
import type { StatusTone } from './status'
import type { SignInPaths, SignInView } from './sign-in'
import type { VisibilityAudience } from './visibility'
import type { ShareChoice, ShareVisibility, StShareChangeEvent } from './share'
import type { StInstallEvent } from './install-prompt'
import type { StampVariant } from './jrvs-works-stamp'
import type { StThemeEvent, ThemeChoice } from './theme-toggle'
import type { DiscordReplySample } from './discord-reply'
import type { BackupImporter, StImportErrorEvent } from './backup-tools'
import type { StTickEvent } from './licence-tick'
import type { PackEditorStatus } from './pack-editor'
import type { ReportQueueData, StModerateEvent } from './report-queue'

/** What every element takes: the attributes any HTML element does. */
type Base = HTMLAttributes<HTMLElement>

declare module 'svelte/elements' {
  interface SvelteHTMLElements {
    'st-box': Base & {
      readonly label?: string
      readonly tone?: BoxTone
      readonly pad?: Space
      readonly flush?: boolean
      readonly native?: boolean
    }
    'st-stack': Base & { readonly gap?: Space; readonly align?: 'start' | 'center' | 'end' }
    'st-cluster': Base & {
      readonly gap?: Space
      readonly justify?: 'start' | 'center' | 'end' | 'between'
      readonly align?: 'center' | 'start' | 'baseline'
      readonly nowrap?: boolean
    }
    'st-grid': Base & { readonly gap?: Space; readonly min?: 'narrow' | 'wide' }
    'st-page': Base & { readonly width?: PageWidth }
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
      readonly native?: boolean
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
    }
    'st-checkbox': Base & {
      readonly checked?: boolean
      readonly disabled?: boolean
      readonly name?: string
      readonly value?: string
      readonly required?: boolean
      readonly native?: boolean
    }
    'st-radio': Base & {
      readonly value?: string
      readonly checked?: boolean
      readonly disabled?: boolean
      readonly native?: boolean
    }
    'st-radio-group': Base & {
      readonly name?: string
      readonly value?: string
      readonly label?: string
      readonly required?: boolean
      readonly disabled?: boolean
      readonly inline?: boolean
    }
    'st-switch': Base & {
      readonly checked?: boolean
      readonly disabled?: boolean
      readonly name?: string
      readonly value?: string
    }
    'st-tabs': Base & {
      readonly selected?: number
      readonly label?: string
      readonly 'onst-change'?: (event: StTabsChangeEvent) => void
    }
    'st-tab-list': Base & { readonly label?: string }
    'st-tab': Base & { readonly selected?: boolean }
    'st-tab-panel': Base & { readonly label?: string; readonly selected?: boolean }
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
    }
    'st-tooltip': Base & {
      readonly text?: string
      readonly placement?: 'top' | 'bottom'
      readonly delay?: number
    }
    'st-dialog': Base & {
      readonly open?: boolean
      readonly heading?: string
      readonly size?: 'default' | 'wide'
      readonly 'close-label'?: string
      readonly native?: boolean
      readonly alert?: boolean
      readonly contained?: boolean
      readonly initialFocus?: HTMLElement | null | undefined
      readonly returnFocus?: HTMLElement | null | undefined
      readonly 'onst-close'?: (event: StCloseEvent) => void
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
    'st-toaster': Base & {
      readonly 'close-label'?: string
      readonly position?: 'bottom-center' | 'bottom-left' | 'bottom-right' | 'top-center'
      readonly label?: string
    }
    'st-state': Base & {
      readonly kind?: StateKind
      readonly heading?: string
      readonly message?: string
      readonly compact?: boolean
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
    'st-stat-block': Base & {
      readonly stats?: readonly Stat[]
      readonly label?: string
      readonly inline?: boolean
    }
    'st-citation': Base & {
      readonly book?: string
      readonly page?: number
      readonly href?: string
      readonly printings?: number
      readonly separator?: string
    }
    'st-search': Base & {
      readonly label?: string
      readonly placeholder?: string
      readonly query?: string
      readonly results?: readonly SearchResult[]
      readonly filter?: boolean
      readonly autoactive?: boolean
      readonly own?: boolean
      readonly variant?: 'inline' | 'hero'
      readonly 'empty-label'?: string
      readonly 'onst-search'?: (event: StSearchEvent) => void
      readonly 'onst-select'?: (event: StSelectEvent) => void
      readonly 'onst-submit'?: (event: StSubmitEvent) => void
      readonly 'onst-option'?: (event: StOptionEvent) => void
    }
    'st-prose': Base
    'st-data-table': Base
    'st-status': Base & {
      readonly tone?: StatusTone
    }
    'st-campaign': Base & {
      readonly 'rail-label'?: string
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
      readonly 'onst-answer'?: (event: CustomEvent<CampaignCardAnswerDetail>) => void
      readonly 'onst-toggle'?: (event: CustomEvent<{ readonly open: boolean }>) => void
    }
    'st-campaign-head': Base & {
      readonly heading?: string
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
    'st-visibility': Base & {
      readonly audience?: VisibilityAudience
    }
    'st-sign-in': Base & {
      readonly view?: SignInView
      readonly methods?: string
      readonly site?: string
      readonly account?: string
      readonly sites?: Readonly<Record<string, string>>
      readonly to?: string
      readonly token?: string
      readonly 'sign-in-href'?: string
      readonly 'sign-up-href'?: string
      readonly 'forgot-href'?: string
      readonly 'cookie-prefix'?: string
      readonly paths?: Partial<SignInPaths>
      readonly 'onst-signed-in'?: (event: CustomEvent<{ readonly to: string }>) => void
    }
    'st-sheet': Base & {
      readonly 'rail-label'?: string
    }
    'st-stat-row': Base & {
      readonly label?: string
      readonly tiles?: boolean
    }
    'st-sheet-columns': Base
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
      readonly 'onst-change'?: (event: StShareChangeEvent) => void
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
    'st-clock': Base & {
      readonly value?: number
      readonly segments?: number
      readonly label?: string
      readonly 'value-text'?: string
      readonly editable?: boolean
      readonly 'onst-change'?: (event: StCountChangeEvent) => void
    }
    'st-feed': Base & {
      readonly label?: string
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
    'st-inbox-item': Base & {
      readonly heading?: string
      readonly time?: string
      readonly datetime?: string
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
    'st-theme-toggle': Base & {
      readonly 'storage-key'?: string
      readonly fallback?: ThemeChoice
      readonly 'light-color'?: string
      readonly 'dark-color'?: string
      readonly 'onst-theme'?: (event: StThemeEvent) => void
    }
    'st-discord-reply': Base & {
      readonly reply?: DiscordReplySample
      readonly label?: string
      readonly author?: string
      readonly avatar?: string
      readonly tag?: string
    }
    'st-licence-tick': Base & {
      readonly licence?: string
      readonly checked?: boolean
      readonly disabled?: boolean
      readonly 'onst-tick'?: (event: StTickEvent) => void
    }
    'st-report-queue': Base & {
      readonly queue?: ReportQueueData
      readonly noun?: string
      readonly busy?: string
      readonly 'onst-moderate'?: (event: StModerateEvent) => void
    }
    'st-pack-editor': Base & {
      readonly status?: PackEditorStatus
      readonly refusals?: readonly string[]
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
    'st-note': Base & {
      readonly tone?: NoteTone
      readonly heading?: string
      readonly inline?: boolean
      readonly href?: string
    }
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
      readonly native?: boolean
      readonly label?: string
      readonly 'onst-toggle'?: (event: CustomEvent<{ readonly open: boolean }>) => void
      readonly 'onst-sign-out'?: (event: CustomEvent<Record<string, never>>) => void
    }
    'st-install-prompt': Base & {
      readonly native?: boolean
      readonly 'onst-install'?: (event: StInstallEvent) => void
    }
    'st-offline-banner': Base
    'st-footer': Base & {
      readonly label?: string
      readonly stamp?: StampVariant
      readonly 'stamp-target'?: string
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
    'st-tip-jar': Base & {
      readonly href?: string
      readonly label?: string
      readonly target?: string
    }
  }
}
