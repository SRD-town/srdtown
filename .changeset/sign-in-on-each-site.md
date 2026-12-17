---
'@kithtown/worker': minor
'@kithtown/ui': minor
---

Sign in on each game site's own page: `handOff.relay` on a site that takes hand-offs answers its own `/auth/relay/` routes by relaying email sign-in, sign-up, forgot and reset to the central site's new `Auth.relay` over a service binding, and signs the visitor in with a pass bound to its own challenge. `handOff.ownSignIn` makes a "Sign in" button sign in at once when the visitor is signed in on the central site, and otherwise land on the site's own sign-in page. `sign-in=discord|google` goes straight through the central site's provider and back. `<st-sign-in>` gains `account` (whose account it is), joins provider links that already carry a query with `&`, shows a relayed sign-up's 202 message, and sends an emailed confirm link's token with a sign-in. `<st-account-menu>` gains `sign-up-href` for a "Create account" link beside "Sign in".
