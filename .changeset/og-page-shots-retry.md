---
'@kithtown/astro': patch
---

`pageShots` draws a preview that never got ready once more on a newly loaded page (`retries`, default 1), so a page that failed to start on a busy build machine no longer fails the build. Closing the build's preview server no longer warns when it has already stopped.
