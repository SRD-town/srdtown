---
"@kithtown/worker": minor
---

Google sign-in in `createAuth` (`google: { clientId, clientSecret }`, migration `GOOGLE_SIGN_IN_SQL`): OpenID Connect with PKCE and the account chooser, issuer, audience and authorized party checked, an account made on the first sign-in and never joined to another by email. A signed-in player attaches Discord or Google to their account with `?link=1` on either sign-in route; the outcome lands in the `<prefix>_linked` cookie (`attached`, `already`, `taken`, `has-other`, `waiting`, `signed-out`, `failed`). Discord attached to an account born by email or Google goes in `linked_discord_id` (`LINKED_DISCORD_SQL`, needed with `password` or `google`), so the account stays `account:<id>` to the rooms and nothing a site saved has to move; `Identity.discord` carries the real Discord id for Discord, bots and Kith. `/auth/session/` answers `methods`, which sign-ins the account has.
