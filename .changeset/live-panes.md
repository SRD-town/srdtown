---
'@kithtown/ui': minor
---

`st-live` panes: a region's children marked `data-live-tab` (with `data-live-name`) each get their own phone tab, ordered by `tab-order`, so a region holding several things (Crew, Rolls, Feed, Rules) keeps one tab each on a phone. `open` and `st-live-open` now carry a tab's value: a region or a pane's name.

`LiveTab` (a region or a pane's name) widens the type of `open` and of `st-live-open`'s `open` from `LiveRegion`; no site used `st-live` before this. An unknown `open` is kept (a pane may still be loading) and shows the main area.
