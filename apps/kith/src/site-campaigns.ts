/**
 * A campaign made on a game site gets its Kith side at once (Jrvs,
 * 2026-12-16: "creating a campaign automatically sets up the kith side").
 *
 * The site's Worker asks through KithGateway (`POST /v1/site-campaigns`) as
 * the GM who made it. Kith makes a table for it in the GM's own circle (their
 * oldest, or a new "My tables") and a `site_backports` row saying which
 * campaign on which site it stands for: the same as a back-ported campaign,
 * so the rest is `src/backport.ts`'s. A GM who has signed in to Kith has the
 * table shown and run by them at once and the site asked to link it
 * (`bringOnto`); one who has not finds it waiting for their first sign-in,
 * seen by nobody until then.
 *
 * Asked twice for one campaign, it answers the same table: a site that lost
 * the first answer asks again safely.
 */
import { and, asc, eq } from 'drizzle-orm'
import { db, schema } from './db/index.ts'
import { mintId } from './db/ids.ts'
import type { Env } from './env.ts'
import type { Site } from './sites.ts'

/** The longest name or site id Kith takes from a site. */
export const SITE_NAME_LIMIT = 100
export const SITE_CAMPAIGN_ID_LIMIT = 100

/** What a site asks for: its own id for the campaign, and its name. */
export interface SiteCampaignInput {
  readonly siteCampaignId: string
  readonly name: string
}

/** The table that stands for it on Kith, and whether this ask made it. */
export interface SiteCampaignAnswer {
  readonly campaignId: string
  readonly created: boolean
}

/** A request body read as an ask, or why it isn't one. */
export function siteCampaignInput(body: unknown): SiteCampaignInput | string {
  const ask = (body ?? {}) as { siteCampaignId?: unknown; name?: unknown }
  const id = typeof ask.siteCampaignId === 'string' ? ask.siteCampaignId.trim() : ''
  const name = typeof ask.name === 'string' ? ask.name.trim() : ''
  if (id === '' || id.length > SITE_CAMPAIGN_ID_LIMIT)
    return `siteCampaignId is the site's own id for the campaign, 1 to ${SITE_CAMPAIGN_ID_LIMIT} characters.`
  if (name === '' || name.length > SITE_NAME_LIMIT)
    return `name is the campaign's name, 1 to ${SITE_NAME_LIMIT} characters.`
  return { siteCampaignId: id, name }
}

/** A table id from a name: lower-case words joined by dashes, or `table` when none are left. */
function slugOf(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60)
      .replace(/-+$/, '') || 'table'
  )
}

async function standsFor(
  env: Env,
  site: Site,
  siteCampaignId: string
): Promise<string | undefined> {
  const row = await db(env)
    .select({ campaignId: schema.siteBackports.campaignId })
    .from(schema.siteBackports)
    .where(
      and(
        eq(schema.siteBackports.site, site),
        eq(schema.siteBackports.siteCampaignId, siteCampaignId)
      )
    )
    .get()
  return row?.campaignId
}

/**
 * The Kith table for a campaign `gm` made on `site`: the one already made for
 * it, or a new one, hidden until they have signed in. The caller then runs
 * `bringOnto(env, gm)`, which shows it to a GM who has and asks the site to link it.
 */
export async function siteCampaign(
  env: Env,
  site: Site,
  gm: string,
  input: SiteCampaignInput
): Promise<SiteCampaignAnswer> {
  const made = await standsFor(env, site, input.siteCampaignId)
  if (made !== undefined) return { campaignId: made, created: false }

  const d = db(env)
  const owned = await d
    .select({ id: schema.circles.id })
    .from(schema.circles)
    .where(eq(schema.circles.ownerUserId, gm))
    .orderBy(asc(schema.circles.createdAt))
    .get()
  const circleId = owned?.id ?? mintId()
  const base = slugOf(input.name)
  const taken = await d
    .select({ id: schema.campaigns.id })
    .from(schema.campaigns)
    .where(eq(schema.campaigns.id, base))
    .get()
  const campaignId = taken ? `${base}-${mintId().slice(0, 6)}` : base

  const table = [
    d.insert(schema.campaigns).values({
      id: campaignId,
      circleId,
      name: input.name,
      kind: 'run',
      state: 'FORMING',
      // Nobody sees it until its GM has signed in (`uncover` shows it then).
      visibility: 'organisers'
    }),
    d.insert(schema.auditLog).values({
      id: crypto.randomUUID(),
      actorUserId: null,
      action: 'campaign.create',
      targetType: 'campaign',
      targetId: campaignId,
      detail: { site, siteCampaignId: input.siteCampaignId }
    }),
    d.insert(schema.siteBackports).values({
      site,
      siteCampaignId: input.siteCampaignId,
      campaignId,
      gmUserId: gm
    })
  ] as const
  try {
    if (owned) await d.batch(table)
    else
      await d.batch([
        d.insert(schema.circles).values({
          id: circleId,
          name: 'My tables',
          slug: `tables-${circleId.slice(0, 6)}`,
          ownerUserId: gm
        }),
        d.insert(schema.auditLog).values({
          id: crypto.randomUUID(),
          actorUserId: null,
          action: 'circle.create',
          targetType: 'circle',
          targetId: circleId,
          detail: { name: 'My tables', site }
        }),
        ...table
      ])
  } catch (error) {
    // Asked twice at once: the batch is all or nothing, so the other ask's table is the one.
    const other = await standsFor(env, site, input.siteCampaignId)
    if (other !== undefined) return { campaignId: other, created: false }
    throw error
  }
  return { campaignId, created: true }
}
