---
'@kithtown/ui': minor
'@kithtown/client': minor
---

`memberCampaign(table)` (from `@kithtown/ui/campaign-card` and its React wrapper) turns the `ManagedTable` a game site reads from Kith into the member card's `campaign`, in the browser where the card renders (its module defines the element, so a Worker hands the table through rather than importing it), so SalvageUnion.io and Duality Town fill the Kith section the same way. The member card takes a `tally` when it has no names, and a channel with no name (it says `channel-name-label`). `ManagedTable` gains `upcoming`, the sessions after the next one (up to `MANAGED_UPCOMING`, 3).
