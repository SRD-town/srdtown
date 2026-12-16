---
'@kithtown/worker': minor
'@kithtown/client': patch
---

A person without Discord is one and the same on Kith and its sites. A site's account tied to a Kith account with no Discord is named `account:<Kith account id>` to the rooms, as Kith names it (`personOfAccount`), so Kith's calls and the gateway carry them like a Discord id. `kithtown/worker/kith` adds `KITH_PERSON`, `isKithPerson` and `kithNames` (Kith's name for a person, then the older names it sends as `aliases`), and `provisionInput` and `adoptInput` take such a person and their aliases. `kithtown/worker/auth` adds `accountIdOfPerson` (the account any of a person's names signs in to) and `accountForPerson` (found, or made ahead tied to Kith's account, with the rooms' name for it).
