# Phase 12: KithGateway, Kith's side

Phase 12 opens `/v1`'s second door (the plan:
[Kith for power GMs](https://claude.ai/artifact/4d1rstRsEW9QXZA8A9h2ZS)): a
service binding a sister site's Worker calls, as the person that site signed in
with Discord. This phase is Kith's side only. Binding salvageunion.io or
duality.town to it is their own work, later.

## Decided

- **One API, a second door.** `KithGateway` (`src/gateway/`) is a named
  entrypoint of Kith's Worker. It serves the same `/v1` routes, through the same
  functions, with the viewer the site names in `kith-viewer` (a Discord id)
  instead of off the cookie. `canSee`/`canAct` decide what that person gets, as
  on kith.town.
- **Only sites Kith names.** A binding names its site in `props.site`, and Kith
  lets in only the ones in `GATEWAY_SITES`. Nothing outside Kith's Cloudflare
  account can reach an entrypoint at all.
- **Less on trust.** The gateway takes the site's word for who the person is, so
  it carries what a player reads (never a table's plan, member list, record or a circle's settings, changes or door) and only a player's own answers: a session's RSVP, a
  poll's dates, a sign-up, their character, the stop sign and the suggestion box.
  Running a table or a circle answers 403 there, and stays on kith.town behind
  Kith's own sign-in.
- **No browser, no origin.** The write guard's origin check is for browsers; a
  binding has none, so the gateway skips it but still wants JSON. Links in its
  answers point at `PUBLIC_ORIGIN`, not at the binding.
- **The client.** `@kithtown/client`'s `kithGateway(env.KITH, discordId)` is
  `kithClient` aimed at the binding.

## The slices

| Slice | What lands |
| --- | --- |
| g1 | `KithGateway`, its site list and its write list; `/v1` takes its viewer from a door; `kithGateway` in `@kithtown/client`. |

## Known, for later

- A write through the gateway is audited under the person, as on kith.town; the
  audit log doesn't yet say which site it came through.
