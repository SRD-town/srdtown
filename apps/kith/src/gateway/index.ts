import { WorkerEntrypoint } from "cloudflare:workers";
import { Hono } from "hono";
import type { Env } from "../env.ts";
import { v1Routes } from "../api/v1/routes.ts";

/**
 * KithGateway: Kith's second door, for its sister sites (phase 12). A site's
 * Worker binds to it as a service (`services: [{ binding: "KITH", service:
 * "kith", entrypoint: "KithGateway", props: { site: "<name>" } }]`) and calls
 * `/v1` through it with `@srdtown/kith`'s client, as a person it signed in with
 * Discord. Nothing on the internet reaches it: only a Worker in Kith's own
 * Cloudflare account that names it in its bindings.
 *
 * It answers the same `/v1` as kith.town, through the same functions, for the
 * viewer the site names, so `canSee`/`canAct` decide everything as they do on
 * the site. What it takes on trust is who that viewer is, so it carries less:
 * what a player reads, and only the writes a player makes with a button. Running a
 * table or a circle stays on kith.town, behind Kith's own sign-in.
 */

/** The sister sites a binding may name. A site joins here, by pull request. */
export const GATEWAY_SITES: ReadonlySet<string> = new Set(["salvageunion", "duality-town"]);

/**
 * The header a site names its signed-in person in: their Discord id. The same
 * as `KITH_VIEWER_HEADER` in @srdtown/kith (test/gateway.test.ts holds them together).
 */
export const VIEWER_HEADER = "kith-viewer";

/**
 * The reads a site may make for its person: what a player sees. Whoever runs a
 * table or circle reads its plan, member list, record, settings, changes and door
 * only on kith.town, since the gateway takes the site's word for who is asking.
 */
const PLAYER_READS: ReadonlyArray<RegExp> = [
  /^\/me$/,
  /^\/me\/agenda$/,
  /^\/session$/,
  /^\/circles\/[^/]+$/,
  /^\/circles\/[^/]+\/games$/,
  /^\/campaigns$/,
  /^\/campaigns\/[^/]+$/,
  /^\/campaigns\/[^/]+\/(roster|sessions)$/,
  /^\/sessions\/[^/]+$/,
  /^\/polls\/[^/]+$/,
  /^\/listings$/,
  /^\/listings\/[^/]+\/[^/]+$/,
  /^\/tables\/[^/]+\/[^/]+$/,
  /^\/tables\/[^/]+\/[^/]+\/pages\/[^/]+$/,
  /^\/games$/,
  /^\/copy$/,
  /^\/homes$/,
  /^\/homes\/[^/]+$/,
  /^\/agenda$/,
  /^\/directory\/campaigns$/,
];

/**
 * The writes a site may make for its person: their own answers, nothing that
 * runs a table. Anything else that is not a read answers 403.
 */
const PLAYER_WRITES: ReadonlyArray<readonly [string, RegExp]> = [
  ["PUT", /^\/sessions\/[^/]+\/rsvp$/],
  ["PUT", /^\/polls\/[^/]+\/response$/],
  ["PUT", /^\/campaigns\/[^/]+\/signup$/],
  ["PUT", /^\/homes\/[^/]+\/character$/],
  ["POST", /^\/homes\/[^/]+\/stop$/],
  ["POST", /^\/homes\/[^/]+\/suggestions$/],
];

const SNOWFLAKE = /^\d{17,20}$/;

type Code = "invalid" | "forbidden" | "not_found";
const STATUS: Record<Code, number> = { invalid: 400, forbidden: 403, not_found: 404 };
const refuse = (code: Code, message: string) => Response.json({ error: { code, message } }, { status: STATUS[code] });

/** The site a binding names, if it is one Kith knows. */
export function siteOf(props: unknown): string | undefined {
  const site = (props as { site?: unknown } | undefined)?.site;
  return typeof site === "string" && GATEWAY_SITES.has(site) ? site : undefined;
}

/** May a gateway caller make this request at all, before `/v1` reads it. */
export function gatewayAllows(method: string, path: string): boolean {
  if (method === "GET" || method === "HEAD") return PLAYER_READS.some((pattern) => pattern.test(path));
  return PLAYER_WRITES.some(([m, pattern]) => m === method && pattern.test(path));
}

/** One request through the gateway, for the site its binding names. */
export async function gatewayFetch(request: Request, env: Env, ctx: ExecutionContext, props: unknown): Promise<Response> {
  const site = siteOf(props);
  if (!site) return refuse("forbidden", "This binding names no site Kith knows.");

  const url = new URL(request.url);
  if (!url.pathname.startsWith("/v1/")) return refuse("not_found", "No such route.");
  const path = url.pathname.slice("/v1".length);
  if (!gatewayAllows(request.method, path)) {
    return refuse("forbidden", "Through the gateway, Kith shows what a player sees and takes their own answers only. Run a table on kith.town.");
  }

  const viewer = request.headers.get(VIEWER_HEADER) ?? undefined;
  if (viewer !== undefined && !SNOWFLAKE.test(viewer)) return refuse("invalid", `${VIEWER_HEADER} is a Discord id.`);

  const app = new Hono<{ Bindings: Env }>();
  app.route("/v1", v1Routes({ via: `gateway:${site}`, viewer: async () => viewer }));
  app.all("*", () => refuse("not_found", "No such route."));
  return app.fetch(request, env, ctx);
}

export class KithGateway extends WorkerEntrypoint<Env> {
  override fetch(request: Request): Promise<Response> {
    return gatewayFetch(request, this.env, this.ctx, (this.ctx as { props?: unknown }).props);
  }
}
