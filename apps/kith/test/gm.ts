import { FIRST_CIRCLE_ID } from '../src/db/schema.ts'

/**
 * Make somebody a circle's GM: its owner, the one person who runs it (Kith has
 * no role between GM and player). Tests that once made an organiser by the
 * server role or a stored row do this instead.
 */
export async function makeGm(
  env: { DB: D1Database },
  userId: string | null,
  circleId: string = FIRST_CIRCLE_ID
): Promise<void> {
  await env.DB.prepare('UPDATE circles SET owner_user_id = ? WHERE id = ?')
    .bind(userId, circleId)
    .run()
}
