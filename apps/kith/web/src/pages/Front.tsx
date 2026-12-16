import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@kithtown/ui/react/button'
import { CampaignCard } from '@kithtown/ui/react/campaign-card'
import type { CampaignCardData } from '@kithtown/ui/campaign-card'
import { FRONT_HIGHLIGHT, SITE_COPY } from '../../../src/site-copy.ts'
import { useDirectory } from '../api.ts'
import { signInHref } from '../signin.ts'
import { Header } from '../components/Header.tsx'
import { Skyline } from '../components/Skyline.tsx'
import { clearFarewell, farewell } from '../farewell.ts'

/** The first circle's slug, as drizzle/0027_circles.sql made it (its id, `FIRST_CIRCLE_ID`, too): Kith's own tables. */
const HOME_CIRCLE_SLUG = 'kith'

/**
 * The front page for somebody who has not signed in: what Kith is, a way to
 * start a circle (sign in, then add the bot on the dashboard), and Kith's
 * own tables. Behind the words, the campaigns Kith shows the world drift by
 * as their campaign cards, and the town at the foot stands in front of them.
 * The slideshow of Kith's own tables is at `/slideshow`.
 */
export function Front() {
  const copy = SITE_COPY.front
  // Shown once, after "Delete my data": leaving the page drops it.
  const [said] = useState(farewell)
  useEffect(() => clearFarewell, [])
  const campaigns = useDirectory().data?.campaigns ?? []
  return (
    <>
      <Header />
      <div className="front-stage">
        {campaigns.length > 0 ? <Drift campaigns={campaigns} /> : null}
        <main className="page front">
          <div className="front-words">
            {said ? (
              <p className="notice" role="status">
                {said}
              </p>
            ) : null}
            <h1>
              <Highlight text={copy.title} word={FRONT_HIGHLIGHT} />
            </h1>
            <p>{copy.body}</p>
            <div className="row">
              <Button variant="primary" href={signInHref('/circles?new')}>
                Start a circle
              </Button>
              <Link to="/c/$slug" params={{ slug: HOME_CIRCLE_SLUG }}>
                Peek at our tables
              </Link>
            </div>
          </div>
          {campaigns.length > 0 ? null : (
            <img className="front-mark" src="/mark.svg" alt="" aria-hidden="true" />
          )}
        </main>
        <Skyline />
      </div>
    </>
  )
}

/** The title with one word in ember. */
function Highlight({ text, word }: { text: string; word: string }) {
  const at = text.indexOf(word)
  if (at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <span className="front-highlight">{word}</span>
      {text.slice(at + word.length)}
    </>
  )
}

/** Cards per copy of a lane: enough that one copy is wider than a wide screen. */
const PER_LANE = 8
/** And no more, however many campaigns there are: each lane holds two copies, forever moving. */
const MOST_PER_LANE = 12
/** Seconds each card takes to slide its own width, in the quickest lane. */
const SECONDS_PER_CARD = 13
/** Each lane's pace, so the three never line up. */
const PACES = [1, 1.45, 1.2] as const

/**
 * Three lanes of campaign cards sliding right to left behind the words,
 * fading in at the right edge and out at the left (styles.css). Each lane is
 * its cards twice over, moved half its width and started again, so it never
 * ends. Decoration only: it is inert and hidden from screen readers, since
 * every campaign in it is a click away on its own page. Someone who asked
 * their system for less motion gets the cards standing still.
 */
function Drift({ campaigns }: { campaigns: CampaignCardData[] }) {
  return (
    <div className="front-drift" aria-hidden="true" inert>
      {PACES.map((pace, lane) => {
        const cards = laneOf(campaigns, lane)
        const style = {
          '--drift-time': `${Math.round(cards.length * SECONDS_PER_CARD * pace)}s`
        } as CSSProperties
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: three fixed lanes
          <div key={lane} className="front-lane" style={style}>
            {[...cards, ...cards].map((campaign, i) => (
              <CampaignCard
                // biome-ignore lint/suspicious/noArrayIndexKey: a campaign may appear more than once in a lane
                key={`${campaign.slug}:${i}`}
                className="front-card"
                campaign={campaign}
              />
            ))}
          </div>
        )
      })}
    </div>
  )
}

/** One copy of a lane: the campaigns from a different starting point per lane, repeated to fill it. */
function laneOf(campaigns: CampaignCardData[], lane: number): CampaignCardData[] {
  const count = Math.min(MOST_PER_LANE, Math.max(PER_LANE, campaigns.length))
  const start = Math.floor((lane * campaigns.length) / PACES.length)
  return Array.from(
    { length: count },
    (_, i) => campaigns[(start + i) % campaigns.length] as CampaignCardData
  )
}
