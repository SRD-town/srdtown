// Kith.town's own colours and type (its Lantern theme, `../lantern.ts`), as
// values for the private `--_*` roles, dark. The Kith section a game site shows
// (`<st-campaign-card variant="member">`) wears these whatever the site's
// theme, so it reads as Kith's. Not a public entry.
import type { CSSResult } from 'lit'
import { unsafeCSS } from 'lit'
import { LANTERN } from '../lantern'

const d = LANTERN.dark
const f = LANTERN.fonts

/** Declarations to put inside a host rule: Lantern's roles, dark. */
export const lantern: CSSResult = unsafeCSS(`
  --_raised: ${d.raised};
  --_sunken: ${d.sunken};
  --_panel: ${d.panel};
  --_line: ${d.line};
  --_rule: ${d.rule};
  --_line-strong: ${d.lineStrong};
  --_ink: ${d.ink};
  --_ink-muted: ${d.inkMuted};
  --_label: ${d.accent};
  --_brand: ${d.brand};
  --_on-brand: ${d.onBrand};
  --_link: ${d.link};
  --_in: ${d.success};
  --_maybe: ${d.warning};
  --_out: ${d.danger};
  --_focus: ${d.focus};
  --_font-body: ${f.body};
  --_font-display: ${f.display};
  --_font-label: ${f.label};
  color-scheme: dark;
`)
