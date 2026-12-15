import type { AgendaEntry, KithClient } from './index'

/** Where Kith shows a table to people: its page on kith.town. */
const KITH_ORIGIN = 'https://kith.town'

/** A campaign id as Kith writes them in a table's address. */
const CAMPAIGN_ID = /^[A-Za-z0-9_-]{1,64}$/

/** The hosts a table's address may be pasted from. */
const KITH_HOSTS: ReadonlySet<string> = new Set(['kith.town', 'www.kith.town'])

/**
 * The Kith campaign a pasted link names, for a game site's "Run on Kith" box:
 * `https://kith.town/table/campaign/<id>` (with or without a page after it, the
 * `https://` or the `www.`), or the bare id. Anything else is `undefined`.
 */
export function kithCampaignId(link: string): string | undefined {
  const text = link.trim()
  if (CAMPAIGN_ID.test(text)) return text
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return undefined
  }
  if (!/^https?:$/.test(url.protocol) || !KITH_HOSTS.has(url.hostname) || url.port !== '')
    return undefined
  const match = /^\/table\/campaign\/([^/]+)/.exec(url.pathname)
  const id = match?.[1] === undefined ? undefined : decodeURIComponent(match[1])
  return id !== undefined && CAMPAIGN_ID.test(id) ? id : undefined
}

/** A campaign's page on kith.town. */
export function kithCampaignUrl(campaignId: string): string {
  return `${KITH_ORIGIN}/table/campaign/${encodeURIComponent(campaignId)}`
}

/** What a game site shows of a table managed on Kith, for the person it asked as. */
export interface ManagedTable {
  readonly campaignId: string
  /** The campaign's name on Kith. */
  readonly name: string
  /** Its page on kith.town. */
  readonly url: string
  /** Whether the person has a seat at it. */
  readonly member: boolean
  /** Whether the person runs it, so may link a site's game to it or unlink it. */
  readonly runs: boolean
  /** Its next session that is still to play, or `null` when none is scheduled. */
  readonly next: AgendaEntry | null
}

/**
 * A table managed on Kith, as a game site's Worker shows it beside its own game,
 * read through KithGateway (`kithGateway(env.KITH, discordId)`).
 *
 * `null` when Kith won't show the table (not found, not this person's, rate
 * limited, Kith's own failure) or can't be reached: the site then leaves the
 * panel out and its game plays on without Kith. A bad request (`invalid`) still
 * throws, since that is the site's bug, and so does an answer not in the shape
 * the contract promises.
 */
export async function managedTable(
  kith: KithClient,
  campaignId: string
): Promise<ManagedTable | null> {
  const [campaign, sessions] = await Promise.allSettled([
    kith.campaign(campaignId),
    kith.campaignSessions(campaignId)
  ])
  for (const result of [campaign, sessions]) {
    // A KithError, read by its shape: index.ts re-exports this file, so it can't import the class.
    const error: unknown = result.status === 'rejected' ? result.reason : undefined
    if (error instanceof Error && 'code' in error && error.code === 'invalid') throw error
  }
  if (campaign.status === 'rejected' || sessions.status === 'rejected') return null
  return {
    campaignId: campaign.value.id,
    name: campaign.value.listing.name,
    url: kithCampaignUrl(campaign.value.id),
    member: campaign.value.member,
    runs: campaign.value.canEdit,
    next: sessions.value.upcoming[0] ?? null
  }
}
