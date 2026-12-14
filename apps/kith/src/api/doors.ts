/**
 * What a door other than kith.town's own may ask `/v1` for. The gateway
 * (`src/gateway/`) and the token door (`src/api/token-door.ts`) both take a
 * person on another's word, a sister site's or a token's, so both carry
 * every read and only the writes a player makes with a button: their own
 * answers, nothing that runs a table. Running a table or a circle, and making
 * tokens, stay on kith.town behind Kith's own sign-in.
 */
const PLAYER_WRITES: ReadonlyArray<readonly [string, RegExp]> = [
  ["PUT", /^\/sessions\/[^/]+\/rsvp$/],
  ["PUT", /^\/polls\/[^/]+\/response$/],
  ["PUT", /^\/campaigns\/[^/]+\/signup$/],
  ["PUT", /^\/homes\/[^/]+\/character$/],
  ["POST", /^\/homes\/[^/]+\/stop$/],
  ["POST", /^\/homes\/[^/]+\/suggestions$/],
];

/** Routes no other door reads either: they are about how you sign in to Kith. */
const SITE_ONLY_READS: readonly RegExp[] = [/^\/me\/tokens(\/|$)/, /^\/circles\/[^/]+\/connect$/];

/** May another door make this request at all, before `/v1` reads it. `path` is under `/v1`. */
export function otherDoorAllows(method: string, path: string): boolean {
  if (SITE_ONLY_READS.some((pattern) => pattern.test(path))) return false;
  if (method === "GET" || method === "HEAD") return true;
  return PLAYER_WRITES.some(([m, pattern]) => m === method && pattern.test(path));
}

/** The one refusal for a request another door doesn't carry. */
export const OTHER_DOOR_REFUSAL = "This door takes a player's own answers only. Run a table on kith.town.";
