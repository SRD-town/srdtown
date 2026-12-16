import type { AgendaEntry, KithClient, PastSession } from './index'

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

/** A Discord channel, as a game site's bot posts to it. */
export interface KithChannel {
  readonly guildId: string
  readonly channelId: string
}

const CHANNEL_URL = /^https:\/\/discord\.com\/channels\/(\d{17,20})\/(\d{17,20})$/

/** The channel a `https://discord.com/channels/<guild>/<channel>` link names, or `null`. */
export function kithChannel(url: string | null | undefined): KithChannel | null {
  const match = CHANNEL_URL.exec(url ?? '')
  return match?.[1] === undefined || match[2] === undefined
    ? null
    : { guildId: match[1], channelId: match[2] }
}

/** How many played sessions, with their recaps, a site's panel is given. */
export const MANAGED_RECENT = 3

/** How many sessions after the next one a site's panel is given. */
export const MANAGED_UPCOMING = 3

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
  /** The sessions on the calendar after `next`, soonest first (up to `MANAGED_UPCOMING`). */
  readonly upcoming: readonly AgendaEntry[]
  /**
   * Its Discord channel, for the person at it or running its circle, so the
   * site's bot posts the table's rolls there; `null` when it has none or the
   * person may not see it.
   */
  readonly channel: KithChannel | null
  /**
   * Its last few played sessions, newest first, each with its recaps (empty
   * unless the person sits at it or runs its circle).
   */
  readonly recent: readonly PastSession[]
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
    next: sessions.value.upcoming[0] ?? null,
    upcoming: sessions.value.upcoming.slice(1, 1 + MANAGED_UPCOMING),
    channel: kithChannel(campaign.value.listing.channelUrl),
    recent: sessions.value.past.slice(0, MANAGED_RECENT)
  }
}
