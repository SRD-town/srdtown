import { type OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { eq, sql } from 'drizzle-orm'
import { db, schema } from '../../db/index.ts'
import { body, json, refusal, refuse, writeGuard, type V1Env } from './http.ts'

/**
 * Whether the bot may DM you about the tables you play at: a table's
 * reminder, date poll and recap, when its GM turned those on
 * (`src/attendance/player-dm.ts`). Yours to turn off on Account, whatever any
 * GM chose. A survey sent to you still reaches you: it is only yours.
 */
const BotDms = z.object({ botDms: z.boolean() }).openapi('BotDms')

const getRoute = createRoute({
  method: 'get',
  path: '/me/dms',
  summary: 'Whether the bot may DM you about the tables you play at',
  responses: { 200: json(BotDms, 'Your choice'), 401: refusal('Not signed in') }
})

const putRoute = createRoute({
  method: 'put',
  path: '/me/dms',
  middleware: [writeGuard] as const,
  summary: 'Let the bot DM you about the tables you play at, or not',
  request: body(BotDms.strict()),
  responses: {
    200: json(BotDms, 'Your choice now'),
    401: refusal('Not signed in'),
    403: refusal('Not sent from Kith.town'),
    415: refusal('Not JSON')
  }
})

export function dmRoutes(v1: OpenAPIHono<V1Env>) {
  v1.openapi(getRoute, async c => {
    const userId = c.get('userId')
    if (!userId) return refuse(c, 'unauthenticated', 'Sign in with Discord first.')
    const user = await db(c.env)
      .select({ botDms: schema.users.botDms })
      .from(schema.users)
      .where(eq(schema.users.discordId, userId))
      .get()
    if (!user) return refuse(c, 'unauthenticated', 'Sign in with Discord first.')
    return c.json({ botDms: user.botDms === 1 }, 200)
  })

  v1.openapi(putRoute, async c => {
    const userId = c.get('userId')!
    const { botDms } = c.req.valid('json')
    const updated = await db(c.env)
      .update(schema.users)
      .set({ botDms: botDms ? 1 : 0, updatedAt: sql`(unixepoch())` })
      .where(eq(schema.users.discordId, userId))
      .returning({ botDms: schema.users.botDms })
    if (updated.length === 0) return refuse(c, 'unauthenticated', 'Sign in with Discord first.')
    return c.json({ botDms: updated[0]!.botDms === 1 }, 200)
  })
}
