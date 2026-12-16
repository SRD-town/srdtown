/**
 * A Discord Activity's URL Mappings, checked in.
 *
 * Discord's proxy reaches only the hosts the developer portal's URL Mappings
 * name, and the portal is the only place they live: Discord has no API to
 * read them. So a site keeps the list it set in the portal in its repo
 * (`ActivityMappings`), the browser maps the same list (`mapActivityUrls`),
 * and two checks hold the portal to it:
 *
 * - `mappingProblems`, offline: the list is well formed, has a root, and
 *   points only at hosts the site lists as its own (never a preview build,
 *   whose host goes away and takes the Activity with it).
 * - `probeMappings`, live: each mapping's probe path, fetched through the
 *   Activity's proxy (`https://<client id>.discordsays.com<prefix><probe>`),
 *   answers what the target answers directly. A portal edit that drifts from
 *   the list fails it.
 *
 * No DOM and no Workers runtime: a gate runs these under Bun.
 */

/** The Discord Activity's frame origin for this application. */
export const activityOrigin = (clientId: string): string => `https://${clientId}.discordsays.com`

/** One URL Mapping, as the portal and the SDK's `patchUrlMappings` both write it. */
export type UrlMapping = { prefix: string; target: string }

/** A mapping as the repo keeps it: what the portal holds, plus how to check it live. */
export type CheckedMapping = UrlMapping & {
  /**
   * A GET path (starting `/`) the target answers the same way every time.
   * Leave it out only for a prefix with nothing to GET (a POST-only path):
   * the live check then skips it.
   */
  probe?: string | undefined
  /**
   * The status the target answers the probe with; 200 unless given. Name a
   * 405 or 404 only for a prefix with nothing to GET, and pick a probe whose
   * body tells this host from the site's others.
   */
  expect?: number | undefined
}

/** The Activity's URL Mappings as the site keeps them. */
export type ActivityMappings = {
  /** The Discord application's id: its frame is `<clientId>.discordsays.com`. */
  clientId: string
  /** The hosts a target may name: the site's own (`salvageunion.io`, `assets.salvageunion.io`). */
  hosts: readonly string[]
  /** Every mapping in the portal, in the portal's order. */
  mappings: readonly CheckedMapping[]
}

const hostOf = (target: string): string => target.split('/')[0] ?? ''

/**
 * The mappings the browser patches: those to another host than the root's.
 * The frame's own origin already reaches the root's host, and the SDK matches
 * a target by its host alone, so patching a same-host mapping (`/auth` to
 * `example.town/auth`) would rewrite every request to that host.
 */
export function browserMappings(config: ActivityMappings): UrlMapping[] {
  const root = config.mappings.find(m => m.prefix === '/')
  const rootHost = root === undefined ? null : hostOf(root.target)
  return config.mappings
    .filter(m => m.prefix !== '/' && hostOf(m.target) !== rootHost)
    .map(({ prefix, target }) => ({ prefix, target }))
}

/** What is wrong with the checked-in list, in words; empty when nothing is. */
export function mappingProblems(config: ActivityMappings): string[] {
  const problems: string[] = []
  if (!/^\d{17,20}$/.test(config.clientId)) {
    problems.push(`clientId "${config.clientId}" is not a Discord application id`)
  }
  const seen = new Set<string>()
  for (const { prefix, target, probe } of config.mappings) {
    const name = `mapping ${prefix}`
    if (!prefix.startsWith('/')) problems.push(`${name}: the prefix must start with /`)
    if (prefix !== '/' && prefix.endsWith('/')) {
      problems.push(`${name}: the prefix must not end with /`)
    }
    if (seen.has(prefix)) problems.push(`${name}: listed twice`)
    seen.add(prefix)
    if (/^[a-z]+:\/\//i.test(target)) {
      problems.push(`${name}: the target is a host and path, with no scheme (${target})`)
    }
    const host = hostOf(target.replace(/^[a-z]+:\/\//i, ''))
    if (!config.hosts.includes(host)) {
      problems.push(
        `${name}: ${host} is not one of the site's hosts (${config.hosts.join(', ')}); never map a preview build`
      )
    }
    if (probe !== undefined && !probe.startsWith('/')) {
      problems.push(`${name}: the probe must start with /`)
    }
  }
  if (!seen.has('/')) problems.push('no root mapping (/): the frame cannot load the site')
  return problems
}

/** One mapping's live result. */
export type ProbeResult = {
  prefix: string
  /** What was fetched through Discord's proxy. */
  proxied: string
  /** What was fetched from the target directly. */
  direct: string
  ok: boolean
  /** The mapping has no probe, so nothing was fetched. */
  skipped?: boolean | undefined
  /** Why it failed, in words. */
  reason?: string | undefined
}

/**
 * Fetches each mapping's probe through the Activity's proxy and from its
 * target: the target must answer the probe's `expect` (200 unless given),
 * so a probe that went stale is caught, and the proxy the same status and
 * the same body.
 * Never throws: a fetch that fails is a failed mapping.
 */
export async function probeMappings(
  config: ActivityMappings,
  fetcher: typeof fetch = fetch
): Promise<ProbeResult[]> {
  const frame = activityOrigin(config.clientId)
  const read = async (url: string): Promise<{ status: number; body: string } | string> => {
    try {
      const res = await fetcher(url, { redirect: 'follow' })
      return { status: res.status, body: await res.text() }
    } catch (err) {
      return err instanceof Error ? err.message : String(err)
    }
  }
  return Promise.all(
    config.mappings.map(async ({ prefix, target, probe, expect }): Promise<ProbeResult> => {
      if (probe === undefined) return { prefix, proxied: '', direct: '', ok: true, skipped: true }
      const base = prefix === '/' ? '' : prefix
      const proxied = `${frame}${base}${probe}`
      const direct = `https://${target.replace(/\/$/, '')}${probe}`
      const [viaProxy, viaTarget] = await Promise.all([read(proxied), read(direct)])
      const fail = (reason: string): ProbeResult => ({ prefix, proxied, direct, ok: false, reason })
      if (typeof viaTarget === 'string') return fail(`the target did not answer: ${viaTarget}`)
      const expected = expect ?? 200
      if (viaTarget.status !== expected) {
        return fail(`the target answered ${viaTarget.status}, not ${expected}: fix the probe`)
      }
      // An empty error answers alike from any host, Discord's own included.
      if (viaTarget.body.trim() === '') {
        return fail('the target answered an empty body: pick a probe whose body names its host')
      }
      if (typeof viaProxy === 'string') return fail(`the proxy did not answer: ${viaProxy}`)
      if (viaProxy.status !== viaTarget.status) {
        return fail(
          `the proxy answered ${viaProxy.status}, the target ${viaTarget.status}: the portal's mapping is missing or wrong`
        )
      }
      if (viaProxy.body !== viaTarget.body) {
        return fail(
          'the proxy answered something else: the portal maps this prefix to another host'
        )
      }
      return { prefix, proxied, direct, ok: true }
    })
  )
}
