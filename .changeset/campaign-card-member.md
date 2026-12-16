---
'@kithtown/ui': minor
---

`<st-campaign-card variant="member">` is now the Kith section for a game site's campaign sidebar: a collapsible panel in Kith's Lantern colours (not a link) with the next session, who's coming and the reader's In / Maybe / Out (`st-answer`, which the site saves and hands back as `answer`; `closed` folds it, `st-toggle` when the reader does), the Discord channel, the sessions after it, the last recap and a button to the campaign on Kith.town. It reads new optional member fields on `CampaignCardData` (`role`, `session`, `attendance`, `answer`, `channel`, `upcoming`, `recap`) and keeps the `member` slot for a site's own extras. The public card is unchanged. This replaces the placeholder `member` variant shipped in 2.14.0 (the public card plus a `member` slot), which no site uses.
