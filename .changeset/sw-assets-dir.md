---
'@kithtown/astro': minor
---

The service worker takes `config.assets`, the folder a build puts its hashed files in (default `/_astro/`), for sites that set Astro's `build.assets`; `precacheFiles(dir, { assets })` reads the same folder. Install now also follows references into its subfolders, and `precacheFiles` throws when a folder passed as `assets` is not in the build at all, rather than listing nothing.
