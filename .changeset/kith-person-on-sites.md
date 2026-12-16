---
'@kithtown/worker': minor
'@kithtown/client': patch
---

A person without Discord is one and the same on Kith and its sites. A site's account tied to a Kith account with no Discord is named `account:<Kith account id>` to the rooms, as Kith names it (`personOfAccount`), so Kith's calls and the gateway carry them like a Discord id. `kithtown/worker/kith` adds `KITH_PERSON`, `isKithPerson` and `kithNames` (Kith's name for a person, then the older names it sends as `aliases`), and `provisionInput` and `adoptInput` take such a person and their aliases given `withoutDiscord` (unset, still only a Discord id). `kithtown/worker/auth` adds `accountIdOfPerson` (the account any of a person's names signs in to) and `accountForPerson` (found, also one made ahead under their Discord username, or made ahead tied to Kith's account, with the rooms' name for it).

A site upgrading: an account already tied to a Kith account without Discord is renamed from `account:<its own id>` to `account:<Kith account id>`, so check that none has saved anything first. A tie that names an account without Discord no longer moves to another account.
