---
"@kithtown/worker": minor
---

Google sign-in in `createAuth` (`google: { clientId, clientSecret }`, migration `GOOGLE_SIGN_IN_SQL`): OpenID Connect with PKCE and the account chooser, an account made on the first sign-in, never joined to another by email. A signed-in player attaches Discord or Google to their account with `?link=1` on either sign-in route; the outcome lands in the `<prefix>_linked` cookie (`attached`, `already`, `taken`, `has-other`, `signed-out`, `failed`). Attaching Discord to an account that had none calls `onPersonChange(accountId, from, to)`, so the site can move what it keyed on `account:<id>`. `/auth/session/` answers `methods`, which sign-ins the account has.
