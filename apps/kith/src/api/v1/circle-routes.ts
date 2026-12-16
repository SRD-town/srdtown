import { type OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { eq } from 'drizzle-orm'
import { db, schema } from '../../db/index.ts'
import type { Env } from '../../env.ts'
import {
  OrganiserRefused,
  addOrganiser,
  organisersOf,
  removeOrganiser
} from '../../hub/organisers.ts'
import { canAct } from '../../hub/visibility.ts'
import { Id, body, json, origin, refusal, refuse, writeGuard, type V1Env } from './http.ts'
import {
  MAX_OWNED_CIRCLES,
  connectUrl,
  issueConnectState,
  makeCircle
} from '../../circles/connect.ts'
import { circleFor } from './me.ts'
import { CircleStagingRefused, setCircleStaging } from '../../projection/staging.ts'
import { Circle, CircleOrganisers } from './schemas.ts'

/**
 * The dashboard's Circle page: who runs a circle beside its owner. Whoever may
 * run the circle (`canAct`, asked afresh every time) reads and changes the
 * list; anybody else is told there is no such circle, as on every other read.
 */
const OrganiserParams = z.object({
  id: z.string().min(1).max(80),
  userId: z.string().min(1).max(40)
})

const organisersRoute = createRoute({
  method: 'get',
  path: '/circles/{id}/organisers',
  summary: 'Who runs one of the circles you run',
  request: { params: Id },
  responses: {
    200: json(CircleOrganisers, 'Who runs it'),
    400: refusal('A malformed id'),
    401: refusal('Not signed in'),
    404: refusal('Not a circle you run')
  }
})

const addRoute = createRoute({
  method: 'put',
  path: '/circles/{id}/organisers/{userId}',
  middleware: [writeGuard] as const,
  summary: 'Let somebody run the circle: anybody Kith.town knows, or any Discord id',
  request: { params: OrganiserParams },
  responses: {
    200: json(CircleOrganisers, 'Who runs it now'),
    400: refusal('Not a Discord id, or a malformed circle id'),
    401: refusal('Not signed in'),
    403: refusal('Not sent from Kith.town'),
    404: refusal('Not a circle you run')
  }
})

const stagingRoute = createRoute({
  method: 'put',
  path: '/circles/{id}/staging',
  middleware: [writeGuard] as const,
  summary:
    'Make a circle you run a test circle, or a real one again, before any of its tables has anything scheduled',
  request: { params: Id, ...body(z.object({ staging: z.boolean() }).strict()) },
  responses: {
    200: json(z.object({ staging: z.boolean() }), 'What it is now'),
    400: refusal('Not an answer, or a malformed id'),
    401: refusal('Not signed in'),
    403: refusal('Not sent from Kith.town'),
    404: refusal('Not a circle you run'),
    409: refusal("Kith.town's own circle, or one whose tables already have something scheduled"),
    415: refusal('Not JSON')
  }
})

const removeRoute = createRoute({
  method: 'delete',
  path: '/circles/{id}/organisers/{userId}',
  middleware: [writeGuard] as const,
  summary: 'Stop somebody running the circle, unless nobody would be left to',
  request: { params: OrganiserParams },
  responses: {
    200: json(CircleOrganisers, 'Who runs it now'),
    400: refusal('A malformed id'),
    401: refusal('Not signed in'),
    403: refusal('Not sent from Kith.town'),
    404: refusal('Not a circle you run'),
    409: refusal('They are the last one who runs it')
  }
})

const makeRoute = createRoute({
  method: 'post',
  path: '/circles',
  middleware: [writeGuard] as const,
  summary: 'Start a circle, owned by you, with no Discord server yet',
  request: { ...body(z.object({ name: z.string().trim().min(1).max(80) }).strict()) },
  responses: {
    201: json(Circle, 'The new circle'),
    400: refusal('No name, or one too long'),
    401: refusal('Not signed in'),
    403: refusal('Not sent from Kith.town'),
    409: refusal(`You own ${MAX_OWNED_CIRCLES} circles already`),
    415: refusal('Not JSON')
  }
})

const connectRoute = createRoute({
  method: 'get',
  path: '/circles/{id}/connect',
  summary:
    "Where to add Kith.town's bot to your Discord server, for a circle you run that has none yet; kith.town only",
  request: { params: Id },
  responses: {
    200: json(
      z.object({ url: z.string().url() }),
      "Discord's page for adding the bot, good for ten minutes"
    ),
    401: refusal('Not signed in'),
    404: refusal('Not a circle you run'),
    409: refusal('It has a server already')
  }
})

/** The circle's id, when this person may run it. A failed Discord lookup is a refusal, never a 500. */
export async function circleToRun(
  env: Env,
  id: string,
  userId: string | undefined
): Promise<string | undefined> {
  if (!userId) return undefined
  const circle = await db(env)
    .select({ id: schema.circles.id })
    .from(schema.circles)
    .where(eq(schema.circles.id, id))
    .get()
  if (!circle) return undefined
  const may = await canAct(env, userId, { circleId: circle.id }).catch((error: unknown) => {
    console.error('circleToRun: canAct failed', circle.id, error)
    return false
  })
  return may ? circle.id : undefined
}

const NOT_YOURS = 'Kith.town has no circle here that you run.'

export function circleRoutes(v1: OpenAPIHono<V1Env>) {
  v1.openapi(makeRoute, async c => {
    const userId = c.get('userId')!
    const made = await makeCircle(c.env, userId, c.req.valid('json').name)
    if (!made.ok && made.reason === 'unknown')
      return refuse(c, 'unauthenticated', 'Sign in with Discord first.')
    if (!made.ok) return refuse(c, 'conflict', `You own ${MAX_OWNED_CIRCLES} circles already.`)
    const circle = await circleFor(c.env, made.id, userId)
    return circle
      ? c.json(circle, 201)
      : refuse(c, 'unauthenticated', 'Sign in with Discord first.')
  })

  v1.openapi(connectRoute, async c => {
    const userId = c.get('userId')
    if (!userId) return refuse(c, 'unauthenticated', 'Sign in with Discord first.')
    const circleId = await circleToRun(c.env, c.req.valid('param').id, userId)
    if (!circleId) return refuse(c, 'not_found', NOT_YOURS)
    const row = await db(c.env)
      .select({ guildId: schema.circles.guildId })
      .from(schema.circles)
      .where(eq(schema.circles.id, circleId))
      .get()
    if (row?.guildId) return refuse(c, 'conflict', 'That circle has its Discord server already.')
    const state = await issueConnectState(c.env, circleId, userId, new Date())
    return c.json({ url: connectUrl(c.env, origin(c), state) }, 200)
  })

  v1.openapi(organisersRoute, async c => {
    const userId = c.get('userId')
    if (!userId) return refuse(c, 'unauthenticated', 'Sign in with Discord first.')
    const circleId = await circleToRun(c.env, c.req.valid('param').id, userId)
    if (!circleId) return refuse(c, 'not_found', NOT_YOURS)
    return c.json(await organisersOf(c.env, circleId), 200)
  })

  v1.openapi(addRoute, async c => {
    const userId = c.get('userId')!
    const { id, userId: who } = c.req.valid('param')
    const circleId = await circleToRun(c.env, id, userId)
    if (!circleId) return refuse(c, 'not_found', NOT_YOURS)
    try {
      await addOrganiser(c.env, circleId, who, userId)
    } catch (error) {
      if (error instanceof OrganiserRefused && error.code === 'invalid')
        return refuse(c, 'invalid', error.message)
      throw error
    }
    return c.json(await organisersOf(c.env, circleId), 200)
  })

  v1.openapi(stagingRoute, async c => {
    const userId = c.get('userId')!
    const circleId = await circleToRun(c.env, c.req.valid('param').id, userId)
    if (!circleId) return refuse(c, 'not_found', NOT_YOURS)
    const { staging } = c.req.valid('json')
    try {
      await setCircleStaging(c.env, circleId, staging, userId)
    } catch (error) {
      if (error instanceof CircleStagingRefused) return refuse(c, 'conflict', error.message)
      throw error
    }
    return c.json({ staging }, 200)
  })

  v1.openapi(removeRoute, async c => {
    const userId = c.get('userId')!
    const { id, userId: who } = c.req.valid('param')
    const circleId = await circleToRun(c.env, id, userId)
    if (!circleId) return refuse(c, 'not_found', NOT_YOURS)
    try {
      await removeOrganiser(c.env, circleId, who, userId)
    } catch (error) {
      if (error instanceof OrganiserRefused && error.code === 'conflict')
        return refuse(c, 'conflict', error.message)
      throw error
    }
    return c.json(await organisersOf(c.env, circleId), 200)
  })
}
