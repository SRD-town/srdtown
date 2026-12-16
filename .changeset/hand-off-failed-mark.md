---
'@kithtown/worker': patch
---

`@kithtown/worker/auth` hand-off: a "Sign in with" button that comes back signed out (the sibling refused, timed out or answered none, or the hand-off cookie was lost) now sets `failedMark`, as a failed Discord sign-in does, so the page can say so. A plain link stays quiet whatever went wrong. The giver echoes the button's `sign-in=1` on the way back (so a lost cookie still knows), and a hand-off that signs in clears the mark.
