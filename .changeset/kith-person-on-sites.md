---
'@kithtown/worker': minor
'@kithtown/client': patch
---

A person without Discord is one and the same on Kith and its sites. A site's account tied to a Kith account with no Discord is named `account:<Kith account id>` to the rooms, as Kith names it, so Kith's calls and the gateway carry them like a Discord id. `kithtown/worker/kith` adds `KITH_PERSON` and `isKithPerson`, and `provisionInput` and `adoptInput` take such a person. `kithtown/worker/auth` adds `accountIdOfPerson` (the account the rooms name a person by) and `accountForPerson` (found, or made ahead tied to Kith's account).
