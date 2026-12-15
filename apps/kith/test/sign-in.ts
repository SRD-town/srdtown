import type { Env } from '../src/env.ts'
import { openKithSession } from '../src/console/session.ts'

/** A kit session for this Discord id: the session cookie's value, as a sign-in leaves it. */
export function signedIn(env: Env, userId: string, now: Date = new Date()): Promise<string> {
  return openKithSession(env, userId, now)
}
