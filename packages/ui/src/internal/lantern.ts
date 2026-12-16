// Kith.town's own colours and type (its Lantern theme, "Lantern, hotter" in
// brand/README.md, as kith.town and its
// embeds wear them), as values for the private `--_*` roles. The Kith section
// a game site shows (`<st-campaign-card variant="member">`) wears these
// whatever the site's theme, so it reads as Kith's. Not a public entry.
import { css } from 'lit'
import type { CSSResult } from 'lit'

/** Declarations to put inside a host rule: Lantern's roles, dark. */
export const lantern: CSSResult = css`
  --_raised: #261b15;
  --_sunken: #160f0b;
  --_panel: #31241c;
  --_line: #4a382c;
  --_rule: #3a2b21;
  --_line-strong: #8f7b6b;
  --_ink: #fff6ec;
  --_ink-muted: #cdbcad;
  --_label: #f3c35c;
  --_brand: #ff6a2b;
  --_on-brand: #160f0b;
  --_link: #ff9a66;
  --_in: #5fbf7a;
  --_maybe: #f2c94c;
  --_out: #ff7a7a;
  --_focus: #ff6a2b;
  --_font-body: 'Hanken Grotesk', system-ui, sans-serif;
  --_font-display: 'Schibsted Grotesk', 'Hanken Grotesk', system-ui, sans-serif;
  --_font-label: 'Bricolage Grotesque', 'Hanken Grotesk', system-ui, sans-serif;
  color-scheme: dark;
`
