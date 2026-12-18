---
'@kithtown/worker': minor
---

`kithtown/worker/kith` holds the one `KithSite` contract: the interface Kith's service binding calls and each game site's `KithSite` entrypoint implements (`provision`, `adopt`, `seat`, `seated`, `account`), with its inputs and answers (`SeatInput`, `SeatedInput`, `KithPersonInput`, `Seated`, `SiteAccount`, `AdoptCall`). `seatedOf(raw)` checks what `seat` and `seated` are given, and `kithNamesHere(sql, names)` drops the `account:<id>` names that are a site's own accounts, as each site did by hand.
