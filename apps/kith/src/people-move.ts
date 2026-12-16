import type { Env } from './env.ts'
import { SETTING_KEYS } from './db/settings.ts'

/**
 * Every column that names a person, by table. Where a table holds one row per
 * person and thing (a seat, an answer), moving a person onto one who already
 * has that row keeps theirs: the update skips it, and the leftover goes with
 * the old person. Keep this beside `privacy/delete.ts`: a new person-keyed
 * column joins both.
 */
export const PERSON_COLUMNS: readonly (readonly [table: string, column: string])[] = [
  ['attendance', 'user_id'],
  ['campaign_members', 'user_id'],
  ['signups', 'user_id'],
  ['session_logs', 'author'],
  ['server_requests', 'user_id'],
  ['server_requests', 'decided_by'],
  ['interest_claims', 'confirmed_by'],
  ['funnel_events', 'user_id'],
  ['audit_log', 'actor_user_id'],
  ['game_days', 'host_user_id'],
  ['date_polls', 'opened_by'],
  ['poll_responses', 'user_id'],
  ['pages', 'updated_by'],
  ['stop_signs', 'user_id'],
  ['suggestions', 'author_user_id'],
  ['api_tokens', 'user_id'],
  ['discord_tokens', 'user_id'],
  ['circle_visits', 'user_id'],
  ['circle_organisers', 'user_id'],
  ['circle_organisers', 'added_by'],
  ['circles', 'owner_user_id'],
  ['surveys', 'created_by'],
  ['survey_answers', 'user_id'],
  ['site_backports', 'gm_user_id'],
  ['feedback', 'sender']
]

/**
 * Moves everything Kith holds for one person onto another, in one batch:
 * somebody who signed up by email (`account:<id>`) attaching their Discord.
 * Not merging, `to` is nobody yet and `from`'s row becomes theirs. Merging,
 * `to` is somebody already (they also signed in with Discord before) and the
 * two become one: `to` keeps their own row and, where both had one, their own
 * seat or answer. The caller says which, as the person agreed to it: should
 * Kith know better by the time the batch runs, it fails rather than turn one
 * into the other (the row clashes on its key, or a merged-away row is left
 * named by nobody).
 *
 * Foreign keys are checked when the batch commits, so the person's row and
 * every row naming them move together. `first` runs in the same batch, ahead
 * of the move: the attachment that makes it theirs, so both land or neither.
 */
export async function movePerson(
  env: Env,
  from: string,
  to: string,
  merge: boolean,
  first: readonly D1PreparedStatement[] = []
): Promise<void> {
  if (from === to) return
  const statements = [env.DB.prepare('PRAGMA defer_foreign_keys = on'), ...first]
  if (!merge)
    // Somebody to DM now: the stand-in's row said nobody (`welcomeStandIn`).
    statements.push(
      env.DB.prepare(
        "UPDATE users SET discord_id = ?, dm_state = 'unknown' WHERE discord_id = ?"
      ).bind(to, from)
    )
  // Both at one table: whoever of them ran it, the one person still does.
  statements.push(
    env.DB.prepare(
      `UPDATE campaign_members SET role = 'gm' WHERE user_id = ? AND role <> 'gm'
       AND campaign_id IN (SELECT campaign_id FROM campaign_members WHERE user_id = ? AND role = 'gm')`
    ).bind(to, from)
  )
  for (const [table, column] of PERSON_COLUMNS)
    statements.push(
      env.DB.prepare(`UPDATE OR IGNORE ${table} SET ${column} = ? WHERE ${column} = ?`).bind(
        to,
        from
      )
    )
  // A circle that named them its admin.
  statements.push(
    env.DB.prepare('UPDATE circle_settings SET value = ? WHERE key = ? AND value = ?').bind(
      JSON.stringify(to),
      SETTING_KEYS.adminUserId,
      JSON.stringify(from)
    )
  )
  // Merged: what could not move (a seat or answer `to` already had) goes
  // with `from`'s own row.
  if (merge) {
    // Still somebody: else the batch fails here (the key cannot be null).
    statements.push(
      env.DB.prepare(
        'INSERT INTO users (discord_id) SELECT NULL WHERE NOT EXISTS (SELECT 1 FROM users WHERE discord_id = ?)'
      ).bind(to)
    )
    for (const [table, column] of PERSON_COLUMNS)
      statements.push(env.DB.prepare(`DELETE FROM ${table} WHERE ${column} = ?`).bind(from))
    statements.push(env.DB.prepare('DELETE FROM users WHERE discord_id = ?').bind(from))
  }
  await env.DB.batch(statements)
}
