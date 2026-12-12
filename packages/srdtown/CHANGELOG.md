# srdtown

## 1.2.0

### Minor Changes

- [#130](https://github.com/jrvs-works/srdtown/pull/130) [`0aeb1f4`](https://github.com/jrvs-works/srdtown/commit/0aeb1f4b3cbc7f8d5a462c0f25dd78571225ffad) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Adds the SRD.town stamp, `<st-srdtown-stamp>` (with React, Vue and Astro wrappers): the book-town in a squircle frame and "SRD.town", one colour, linking to srd.town; `mark-only` shows the book-town alone for a narrow row. `<st-footer>` now draws it between the slotted stamps and JRVS.works, so a site that rolls dice reads Rolls by RANDSUM, SRD.town, JRVS.works; `stamp-target` reaches it too, and it is the footer's `srdtown-stamp` part.

### Patch Changes

- Updated dependencies [[`0aeb1f4`](https://github.com/jrvs-works/srdtown/commit/0aeb1f4b3cbc7f8d5a462c0f25dd78571225ffad)]:
  - @srdtown/ui@1.2.0
  - @srdtown/api@1.2.0
  - @srdtown/astro@1.2.0
  - @srdtown/bot@1.2.0
  - @srdtown/core@1.2.0
  - @srdtown/gates@1.2.0
  - @srdtown/kith@1.2.0
  - @srdtown/rules@1.2.0
  - @srdtown/worker@1.2.0

## 1.1.0

### Minor Changes

- [#127](https://github.com/jrvs-works/srdtown/pull/127) [`0f7192d`](https://github.com/jrvs-works/srdtown/commit/0f7192dd4a8bd0dd64b7756266fb24aff777aa17) Thanks [@alxjrvs](https://github.com/alxjrvs)! - New package `srdtown`: the whole framework in one install, every `@srdtown` package as a subpath (`srdtown/ui/button`, `srdtown/worker/auth`; `srdtown` itself is `@srdtown/core`), with the `srdtown` command (`srdtown gates`, `srdtown rules`). `@srdtown/astro`'s `astro` peer is now optional, so a site without Astro that installs `srdtown` is not given Astro.

### Patch Changes

- Updated dependencies [[`48604fd`](https://github.com/jrvs-works/srdtown/commit/48604fd53d53c57582bedbec5d277fdc178bc37e), [`69c7013`](https://github.com/jrvs-works/srdtown/commit/69c701371d568a1350548a0dc5f4598f18acade2), [`0f7192d`](https://github.com/jrvs-works/srdtown/commit/0f7192dd4a8bd0dd64b7756266fb24aff777aa17)]:
  - @srdtown/kith@1.1.0
  - @srdtown/api@1.1.0
  - @srdtown/astro@1.1.0
  - @srdtown/core@1.1.0
  - @srdtown/gates@1.1.0
  - @srdtown/rules@1.1.0
  - @srdtown/ui@1.1.0
  - @srdtown/worker@1.1.0
  - @srdtown/bot@1.1.0
