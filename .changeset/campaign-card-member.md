---
'@kithtown/ui': minor
---

`<st-campaign-card variant="member">` is now the Kith section for a game site's campaign sidebar: a collapsible panel in Kith's Lantern colours (not a link) with the next session, who's coming and the reader's In / Maybe / Out (`st-answer`, cancelable; `st-toggle` when it folds), the Discord channel, the sessions after it, the last recap and a button to the campaign on Kith.town. It reads new optional member fields on `CampaignCardData` (`role`, `session`, `attendance`, `answer`, `channel`, `upcoming`, `recap`) and keeps the `member` slot for a site's own extras. The public card is unchanged.
