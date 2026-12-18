---
"@kithtown/ui": minor
"@kithtown/bot": minor
"@kithtown/worker": patch
"kithtown": minor
---

Kit hygiene. `@kithtown/ui/lantern` and `@kithtown/ui/themes/lantern.css` ship Lantern, Kith.town's theme, dark and light, from one source; the Kith section's inner surface now uses Lantern's sunken (`#100a07`). The React, Vue, Astro and Svelte wrappers are written from `elements.json`: every wrapper now takes each prop with `| undefined`, Vue's checkbox, radio and radio group take `aria-label`, Astro's account menu, sign-in and toaster take the props they were missing, and Astro's types match the elements' (`Space`, now exported from box, stack, cluster and grid). `@kithtown/bot` re-exports `@randsum/discord` by name instead of `export *`, so a RANDSUM release changes the kit only through a kit change. The worker's sign-in is split into parts, with no change to its API.
