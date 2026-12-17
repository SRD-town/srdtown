---
'@kithtown/ui': patch
---

`st-sheet` and `st-campaign` never run wider than the site's frame (`--st-frame`, the header's width): their host caps at it and centres, even in a column that is wider. A site whose sheet bleeds on purpose sets `max-inline-size: none` on the element.
