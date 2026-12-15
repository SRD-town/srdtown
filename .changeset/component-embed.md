---
'@kithtown/bot': minor
'@kithtown/astro': minor
---

`@kithtown/bot/components`: Discord's Components V2 as plain data (`toComponentsV2`) and a page's Component Embed (`componentEmbedJson`, `fitsComponentEmbed`, `COMPONENT_EMBED_MAX_BYTES`, `escapeJsonForScript`), loading no Discord library. `componentEmbedScript(json)` in `@kithtown/astro/head` (and `<Head componentEmbed>`) writes it in `<script id="discord:component-embed">`.
