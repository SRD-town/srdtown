# Phase 13: api.kith.town/v1, with tokens

Phase 13 opens `/v1`'s third door (the plan:
[Kith for power GMs](https://claude.ai/artifact/4d1rstRsEW9QXZA8A9h2ZS)): any
program a person runs reads Kith as them, with a token they make on their Profile.

## Decided

- **A token is a person.** `api_tokens` holds each token's SHA-256, its name, and
  when it was made and last used (to the hour). The token itself (`kith_…`) is
  shown once, when it is made. Ten each; revoking deletes the row, and deleting
  your data deletes them all.
- **Only kith.town makes them.** `GET`/`POST /me/tokens` and
  `DELETE /me/tokens/{id}` answer only kith.town's own door, behind the sign-in
  cookie. A token never makes another, and the gateway never sees them.
- **The same `/v1`.** `api.kith.town` is a Custom Domain of Kith's Worker that
  answers only `/v1` (`src/api/token-door.ts`), through the same functions, with
  the viewer off `Authorization: Bearer`. Like the gateway it carries every read
  and a player's own answers only (`src/api/doors.ts`). With no token it answers
  what anybody may read; a wrong or revoked token is a 401, never read as nobody.
- **Any origin.** A token is no cookie, so the door answers CORS for any origin: a
  page can only send a token its own user gave it.

## The slices

| Slice | What lands |
| --- | --- |
| t1 | `api_tokens`, the Profile's API tokens panel, `/me/tokens`, and `api.kith.town/v1`. |

## Known, for later

- No rate limit of its own yet; Cloudflare's rate limiting binding is the likely tool.
- Tokens are all-or-nothing within the door's reads and answers; no scopes.
