/**
 * A campaign made on a game site gets its Kith side at once (Jrvs,
 * 2026-12-16: "creating a campaign automatically sets up the kith side").
 *
 * The site's Worker asks through KithGateway (`POST /v1/site-campaigns`) as
 * the GM who made it. Kith makes a table for it in the GM's own "My tables"
 * circle, its id the name's slug plus a mark, and a `site_backports` row saying which
 * campaign on which site it stands for: the same as a back-ported campaign,
 * so the rest is `src/backport.ts`'s. A GM who has signed in to Kith has the
 * table shown and run by them at once and the site asked to link it
 * (`bringOnto`); one who has not finds it waiting for their first sign-in,
 * seen by nobody until then.
 *
 * Asked twice for one campaign, it answers the same table: a site that lost
 * the first answer asks again safely.
 */
import { and, asc, eq, isNull, like } from 'drizzle-orm'
import { db, schema } from './db/index.ts'
import { mintId } from './db/ids.ts'
import type { Env } from './env.ts'
import type { Site } from './sites.ts'

/** The circle a GM's site tables go in. */
const MY_TABLES = 'My tables'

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
      // Room for a `-xxxxxx` suffix inside the 64 characters a Kith id may have (`KITH_ID`).
      .slice(0, 57)
      .replace(/-+$/, '') || 'table'
  )
}

/** The site's campaign is another GM's on Kith: a site never moves a table between GMs. */
export class SiteCampaignClash extends Error {
  constructor() {
    super('That campaign already has a Kith table run by another GM.')
    this.name = 'SiteCampaignClash'
  }
}

async function standsFor(
  env: Env,
  site: Site,
  siteCampaignId: string,
  gm: string
): Promise<string | undefined> {
  const row = await db(env)
    .select({
      campaignId: schema.siteBackports.campaignId,
      gmUserId: schema.siteBackports.gmUserId
    })
    .from(schema.siteBackports)
    .where(
      and(
        eq(schema.siteBackports.site, site),
        eq(schema.siteBackports.siteCampaignId, siteCampaignId)
      )
    )
    .get()
  if (row && row.gmUserId !== gm) throw new SiteCampaignClash()
  return row?.campaignId
}

/**
 * The circle a GM's site tables go in: their own "My tables" (the back-port
 * made one for most site GMs), made the first time. Never a server's circle
 * or a test one, so nobody else, organisers included, sees a table its GM
 * has not yet signed in for. The slug made here has an underscore, which no
 * circle named on Kith can have (`slugify`), so two asks at once find the
 * same one and nobody can take it first.
 */
async function circleFor(env: Env, site: Site, gm: string): Promise<string> {
  const d = db(env)
  const mine = and(
    eq(schema.circles.ownerUserId, gm),
    eq(schema.circles.name, MY_TABLES),
    isNull(schema.circles.guildId),
    eq(schema.circles.staging, 0)
  )
  const owned = await d
    .select({ id: schema.circles.id })
    .from(schema.circles)
    .where(and(mine, like(schema.circles.slug, 'tables%')))
    .orderBy(asc(schema.circles.createdAt))
    .get()
  if (owned) return owned.id
  // `tables_<gm>` taken but no longer theirs to fill (a server joined it, or it became a test
  // circle): a new one under a marked slug.
  for (const slug of [`tables_${gm}`, `tables_${gm}_${mintId().slice(0, 6)}`]) {
    const made = await d
      .insert(schema.circles)
      .values({ id: mintId(), name: MY_TABLES, slug, ownerUserId: gm })
      .onConflictDoNothing()
      .returning({ id: schema.circles.id })
    const circle = made[0]
    if (circle) {
      await d.insert(schema.auditLog).values({
        id: crypto.randomUUID(),
        actorUserId: null,
        action: 'circle.create',
        targetType: 'circle',
        targetId: circle.id,
        detail: { name: MY_TABLES, site }
      })
      return circle.id
    }
    const other = await d
      .select({ id: schema.circles.id })
      .from(schema.circles)
      .where(and(mine, eq(schema.circles.slug, slug)))
      .get()
    if (other) return other.id
  }
  throw new Error(`No "${MY_TABLES}" circle for ${gm}.`)
}

/**
 * The Kith table for a campaign `gm` made on `site`: the one already made for
 * it, or a new one, hidden until they have signed in. The caller then runs
 * `bringOnto(env, gm)`, which shows it to a GM who has and asks the site to
 * link it. Throws `SiteCampaignClash` when another GM's table stands for it.
 */
export async function siteCampaign(
  env: Env,
  site: Site,
  gm: string,
  input: SiteCampaignInput
): Promise<SiteCampaignAnswer> {
  const made = await standsFor(env, site, input.siteCampaignId, gm)
  if (made !== undefined) return { campaignId: made, created: false }

  const d = db(env)
  const circleId = await circleFor(env, site, gm)
  const base = slugOf(input.name)
  // Always a marked id: a hidden table never takes a name a GM on Kith may want, and a
  // second try picks another mark in the unlikely case the first was taken meanwhile.
  for (const attempt of [1, 2]) {
    const campaignId = `${base}-${mintId().slice(0, 6)}`
    try {
      await d.batch([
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
      ])
      return { campaignId, created: true }
    } catch (error) {
      // Asked twice at once: the batch is all or nothing, so the other ask's table is the one.
      const other = await standsFor(env, site, input.siteCampaignId, gm)
      if (other !== undefined) return { campaignId: other, created: false }
      if (attempt === 2) throw error
    }
  }
  throw new Error('unreachable')
}
