/**
 * The site's own words: its front page (a stranger's, and a signed-in
 * person's home), the games hub and the agenda's headings. They are kept here, not in D1, so a change to them is a pull
 * request (docs/CMS.md). The words a person writes about their own tables
 * (a game's tagline, pitch and art) are theirs to edit in the dashboard.
 *
 * Moved here on 13 December 2026 from the `sections` entries imported from
 * EmDash, word for word: kith.town's `/api/v1/copy` served `home`, `games`
 * and `agenda`, and nothing else (no `conduct`, so the rules page kept its
 * own). The site imports this file too, so `/v1/copy` and the pages can't
 * disagree.
 */
export interface SiteCopy {
  title: string | null;
  kicker: string | null;
  /** Markdown. */
  body: string | null;
}

export const SITE_COPY = {
  /** The front page a stranger sees: Kith as a hub for any GM (open sign-up, Jrvs 2026-12-12 mockups). */
  front: {
    title: "Run every table from one place.",
    kicker: null,
    body: "Campaigns and one-shots on your Discord server: who's in, whether it runs, and what happens when it doesn't. Free for any GM.",
  },
  home: {
    title: "Every game we run, in one place.",
    kicker: "The Orrey of Worlds",
    body: "Each game has a home base: who plays whom, when it meets next, its links and what the table knows.",
  },
  games: {
    title: "Games",
    kicker: null,
    body: "Every table we run. Each one has a home base with who plays whom and when it meets next.",
  },
  agenda: { title: "Agenda", kicker: null, body: null },
} as const satisfies Record<string, SiteCopy>;
