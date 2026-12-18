// <OfflineBanner>: <st-offline-banner> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import '../offline-banner'

export type OfflineBannerProps = Record<never, never>

export const OfflineBanner: VueWrapper<OfflineBannerProps> = wrapVue<OfflineBannerProps>(
  'StOfflineBanner',
  'st-offline-banner',
  []
)
