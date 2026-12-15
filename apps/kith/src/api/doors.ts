/**
 * What a door other than kith.town's own may ask `/v1` for. The gateway
 * (`src/gateway/`) and the token door (`src/api/token-door.ts`) both take a
 * person on another's word, a sister site's or a token's, so both carry
 * only the writes a player makes with a button: their own answers, nothing
 * that runs a table. The token door carries every read its person may make;
 * the gateway, which takes a site's word for who is asking, only what a
 * player reads (`src/gateway/`). Running a table or a circle, and making
 * tokens, stay on kith.town behind Kith's own sign-in.
 */
const PLAYER_WRITES: ReadonlyArray<readonly [string, RegExp]> = [
  ["PUT", /^\/sessions\/[^/]+\/rsvp$/],
  ["PUT", /^\/polls\/[^/]+\/response$/],
  ["PUT", /^\/campaigns\/[^/]+\/signup$/],
  ["PUT", /^\/homes\/[^/]+\/character$/],
  ["POST", /^\/homes\/[^/]+\/stop$/],
  ["POST", /^\/homes\/[^/]+\/suggestions$/],
  ["PUT", /^\/surveys\/[^/]+\/answers$/],
];

/** Routes no other door reads either: they are about how you sign in to Kith. */
const SITE_ONLY_READS: readonly RegExp[] = [/^\/me\/tokens(\/|$)/, /^\/circles\/[^/]+\/connect$/];

/** May another door make this request at all, before `/v1` reads it. `path` is under `/v1`. */
export function otherDoorAllows(method: string, path: string): boolean {
  return otherDoorRefusal(method, path) === undefined;
}

/** Why another door won't carry this request, or nothing when it will. `path` is under `/v1`. */
export function otherDoorRefusal(method: string, path: string): string | undefined {
  if (SITE_ONLY_READS.some((pattern) => pattern.test(path))) return "Tokens are made and revoked on kith.town.";
  if (method === "GET" || method === "HEAD") return undefined;
  if (PLAYER_WRITES.some(([m, pattern]) => m === method && pattern.test(path))) return undefined;
  return "This door takes a player's own answers only. Run a table on kith.town.";
}
