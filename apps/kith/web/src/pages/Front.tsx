import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@kithtown/ui/react/button'
import { SITE_COPY } from '../../../src/site-copy.ts'
import { signInHref } from '../signin.ts'
import { Header } from '../components/Header.tsx'
import { Skyline } from '../components/Skyline.tsx'
import { clearFarewell, farewell } from '../farewell.ts'

/** The first circle's slug, as drizzle/0027_circles.sql made it (its id, `FIRST_CIRCLE_ID`, too): Kith's own tables. */
const HOME_CIRCLE_SLUG = 'kith'

/**
 * The front page for somebody who has not signed in: what Kith is, a way to
 * start a circle (sign in, then add the bot on the dashboard), and Kith's
 * own tables. The slideshow of those tables is at `/slideshow`.
 */
export function Front() {
  const copy = SITE_COPY.front
  // Shown once, after "Delete my data": leaving the page drops it.
  const [said] = useState(farewell)
  useEffect(() => clearFarewell, [])
  return (
    <>
      <Header />
      <main className="page front">
        <div className="front-words">
          {said ? (
            <p className="notice" role="status">
              {said}
            </p>
          ) : null}
          <h1>{copy.title}</h1>
          <p>{copy.body}</p>
          <div className="row">
            <Button variant="primary" href={signInHref('/circles?new')}>
              Start a circle
            </Button>
            <Link to="/c/$slug" params={{ slug: HOME_CIRCLE_SLUG }}>
              See Kith.town's own tables
            </Link>
          </div>
        </div>
        <img className="front-mark" src="/mark.svg" alt="" aria-hidden="true" />
      </main>
      <Skyline />
    </>
  )
}
