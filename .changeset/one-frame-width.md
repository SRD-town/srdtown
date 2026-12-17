---
'@kithtown/ui': minor
---

One frame for a site's header, main column and footer: `st-page` and `st-footer` now read `--st-frame` (content width, 72rem) and `--st-gutter` (least space beside it, 1rem), and the new `@kithtown/ui/frame.css` (`kithtown/ui/frame.css`) gives a site's own header the same edges with `.st-frame` or, on a full-bleed bar, `.st-frame-inset`. `--st-footer-width` still works and wins over `--st-frame` for the footer alone.
