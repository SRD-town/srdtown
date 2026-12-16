---
"@kithtown/worker": minor
---

Google sign-in in `createAuth` (`google: { clientId, clientSecret }`, migration `GOOGLE_SIGN_IN_SQL`): OpenID Connect with PKCE and the account chooser, an account made on the first sign-in, never joined to another by email. A signed-in player attaches Discord or Google to their account with `?link=1` on either sign-in route; the outcome lands in the `<prefix>_linked` cookie (`attached`, `already`, `taken`, `has-other`, `waiting`, `signed-out`, `failed`). Attaching Discord to an account that had none calls `onPersonChange(accountId, from, to)` once the id is written, so the site moves what it keyed on `account:<id>`; if that throws, the id comes off again, and a site without the hook cannot attach Discord to such an account. Google ID tokens are checked for issuer and audience. `/auth/session/` answers `methods`, which sign-ins the account has.
