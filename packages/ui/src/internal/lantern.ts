// Kith.town's own colours and type (its Lantern theme, as kith.town and its
// embeds wear them), as values for the private `--_*` roles. The Kith section
// a game site shows (`<st-campaign-card variant="member">`) wears these
// whatever the site's theme, so it reads as Kith's. Not a public entry.
import { css } from 'lit'
import type { CSSResult } from 'lit'

/** Declarations to put inside a host rule: Lantern's roles, dark. */
export const lantern: CSSResult = css`
  --_raised: #2a2522;
  --_sunken: #181513;
  --_panel: #342e2a;
  --_line: #4a403a;
  --_rule: #3a322d;
  --_line-strong: #8f8177;
  --_ink: #f4eee8;
  --_ink-muted: #c4b8ad;
  --_label: #e2c48e;
  --_brand: #ff8a4c;
  --_on-brand: #1c1714;
  --_link: #ffb38a;
  --_in: #5fbf7a;
  --_maybe: #f2c94c;
  --_out: #ff7a7a;
  --_focus: #ff8a4c;
  --_font-body: 'Hanken Grotesk', system-ui, sans-serif;
  --_font-display: 'Schibsted Grotesk', 'Hanken Grotesk', system-ui, sans-serif;
  --_font-label: 'Bricolage Grotesque', 'Hanken Grotesk', system-ui, sans-serif;
  color-scheme: dark;
`
