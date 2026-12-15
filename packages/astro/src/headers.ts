/**
 * `@kithtown/astro/headers`: the response headers every site sends, as a
 * Cloudflare `_headers` block. A site's own `_headers` keeps everything that is
 * its own (its CSP above all, which names the site's own origins); the
 * baseline goes in front of it, under `/*`.
 *
 * Without the integration (a site whose build is not Astro's), call
 * `withBaseline` on the file's text and write the result.
 */

/** The headers every page of every site sends. No CSP: that one is each site's own. */
export const BASELINE_HEADERS: Readonly<Record<string, string>> = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
}

/**
 * The baseline a site sends: `BASELINE_HEADERS` with the site's changes. A
 * header set to `false` is left out; a string replaces the baseline's value.
 */
export type BaselineChanges = Readonly<Record<string, string | false>>

interface Rule {
  path: string
  /** Lower-cased names the rule sets. */
  sets: Set<string>
  /** Lower-cased names the rule detaches (`! Name`). */
  detaches: Set<string>
  /** Index of the rule's path line in the file's lines. */
  line: number
}

/** The rules of a `_headers` file: each path line and the names under it. */
function rulesOf(lines: readonly string[]): Rule[] {
  const rules: Rule[] = []
  lines.forEach((raw, line) => {
    const text = raw.trim()
    if (text === '' || text.startsWith('#')) return
    // A path starts at the line's start; its headers are indented under it.
    if (!/^\s/.test(raw)) {
      rules.push({ path: text, sets: new Set(), detaches: new Set(), line })
      return
    }
    const rule = rules.at(-1)
    if (!rule) return
    const detached = /^!\s*([^:\s]+)\s*$/.exec(text)?.[1]
    if (detached) {
      rule.detaches.add(detached.toLowerCase())
      return
    }
    const name = /^([^:\s]+)\s*:/.exec(text)?.[1]
    if (name) rule.sets.add(name.toLowerCase())
  })
  return rules
}

/** The lower-cased names the site's own `/*` rules set. */
export function siteWideHeaders(text: string): Set<string> {
  return new Set(
    rulesOf(text.replace(/\r\n/g, '\n').split('\n'))
      .filter(rule => rule.path === '/*')
      .flatMap(rule => [...rule.sets])
  )
}

/** A rule path's literal start, before any splat or placeholder. */
const literalStart = (path: string): string => path.split(/[*:]/)[0] ?? ''

/** Whether two rule paths may match the same request: one's literal start begins the other's. */
const mayOverlap = (a: string, b: string): boolean => {
  const [x, y] = [literalStart(a), literalStart(b)]
  return x.startsWith(y) || y.startsWith(x)
}

/** How many rules a `_headers` text has: Cloudflare reads the first 100 and ignores the rest. */
export function ruleCount(text: string): number {
  return rulesOf(text.replace(/\r\n/g, '\n').split('\n')).length
}

/** Cloudflare's cap on `_headers` rules. */
export const MAX_HEADER_RULES = 100

/** The baseline with a site's changes, in the baseline's order then the site's additions. */
export function baselineWith(changes: BaselineChanges = {}): Record<string, string> {
  const out: Record<string, string> = {}
  const changed = new Map(
    Object.entries(changes).map(([name, value]) => [name.toLowerCase(), value])
  )
  for (const [name, value] of Object.entries(BASELINE_HEADERS)) {
    const change = changed.get(name.toLowerCase())
    changed.delete(name.toLowerCase())
    if (change === false) continue
    out[name] = change ?? value
  }
  for (const [name, value] of Object.entries(changes))
    if (value !== false && changed.has(name.toLowerCase())) out[name] = value
  return out
}

/**
 * The site's `_headers` text with the baseline in front, under `/*`.
 *
 * - A header the site's own `/*` rule already sets is left to the site: two
 *   rules that set the same header are joined with a comma, so the baseline
 *   steps aside rather than doubling it.
 * - A rule for some other path that sets a baseline header (Vellum's app sets
 *   its own `Permissions-Policy`, say) gets a `! Name` line first, so its value
 *   replaces the baseline's instead of joining it. Only the first of the
 *   site's rules that may match the same paths gets one: a detach removes
 *   every earlier value, the site's own too, so a later overlapping rule
 *   still joins the first as it did before.
 *
 * The site's text is kept as it is, lines and comments included.
 */
export function withBaseline(own = '', changes: BaselineChanges = {}): string {
  const lines = own.replace(/\r\n/g, '\n').split('\n')
  const rules = rulesOf(lines)
  const siteWide = siteWideHeaders(own)
  const baseline = Object.entries(baselineWith(changes)).filter(
    ([name]) => !siteWide.has(name.toLowerCase())
  )
  if (baseline.length === 0) return own
  const sent = new Map(baseline.map(([name]) => [name.toLowerCase(), name]))

  // Which header each narrower rule detaches: the baseline's, unless an earlier
  // rule of the site's that may match the same paths already set (or detached) it.
  const narrower = rules.filter(rule => rule.path !== '/*')
  const detaches = narrower.map((rule, at) =>
    [...rule.sets].filter(
      name =>
        sent.has(name) &&
        !rule.detaches.has(name) &&
        !narrower
          .slice(0, at)
          .some(
            earlier =>
              (earlier.sets.has(name) || earlier.detaches.has(name)) &&
              mayOverlap(earlier.path, rule.path)
          )
    )
  )
  // Detach lines go in after each path line, last rule first so the indices hold.
  for (let at = narrower.length - 1; at >= 0; at--) {
    const rule = narrower[at]
    const names = detaches[at] ?? []
    if (rule && names.length > 0)
      lines.splice(rule.line + 1, 0, ...names.map(name => `  ! ${sent.get(name)}`))
  }

  const head = [
    '# The Kith.town baseline (@kithtown/astro/headers). No CSP: that is each',
    "# site's own, in its _headers.",
    '/*',
    ...baseline.map(([name, value]) => `  ${name}: ${value}`)
  ].join('\n')
  const rest = lines.join('\n').replace(/^\n+/, '')
  return rest.trim() === '' ? `${head}\n` : `${head}\n\n${rest}${rest.endsWith('\n') ? '' : '\n'}`
}
