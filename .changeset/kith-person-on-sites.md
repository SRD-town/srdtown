---
'@kithtown/worker': minor
'@kithtown/client': patch
---

A person without Discord can be one and the same on Kith and its sites. With the new `handOff.centralNames`, a site names an account tied to a Kith account with no Discord `account:<Kith account id>` to the rooms, as Kith does (`personOfAccount`), and such a tie never moves; unset, nothing changes. Turning it on renames accounts already tied that way, so a site checks none has saved anything first. `kithtown/worker/kith` adds `KITH_PERSON`, `isKithPerson` and `kithNames` (Kith's name for a person, then the older names it sends as `aliases`), and `provisionInput` and `adoptInput` take such a person and their aliases given `withoutDiscord` (unset, still only a Discord id). `kithtown/worker/auth` adds `accountIdOfPerson` (the account any of a person's names signs in to) and `accountForPerson` (found, or made ahead as their first visit would make it, with the rooms' name for it); both take the site's `handOff` and refuse without `centralNames`.
