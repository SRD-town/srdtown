import { type OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { exportUserData } from '../../privacy/export.ts'
import { json, refusal, refuse, type V1Env } from './http.ts'

/**
 * Everything Kith holds about you, as one file (Account, "Download my data").
 * On kith.town only: no other door reads it (`src/api/doors.ts`).
 */
const dataRoute = createRoute({
  method: 'get',
  path: '/me/data',
  summary: 'Everything Kith.town holds about you, as one JSON file',
  description:
    'Every row keyed to you, less your feed token, your Discord sign-in and the hashes of your API tokens.',
  responses: {
    200: json(z.record(z.string(), z.unknown()).openapi('YourData'), 'It, as an attachment'),
    401: refusal('Not signed in')
  }
})

export function accountRoutes(v1: OpenAPIHono<V1Env>) {
  v1.openapi(dataRoute, async c => {
    const userId = c.get('userId')
    if (!userId) return refuse(c, 'unauthenticated', 'Sign in with Discord first.')
    const data = await exportUserData(c.env, userId, new Date())
    if (!data) return refuse(c, 'unauthenticated', 'Sign in with Discord first.')
    return c.json(data, 200, {
      'content-disposition': 'attachment; filename="kith-data.json"',
      'cache-control': 'no-store'
    })
  })
}
