import { Link } from '@tanstack/react-router'
import { Footer } from '@kithtown/ui/react/footer'

/**
 * The foot of every scrolling page: Kith's own links on the left and the
 * Kith.town and JRVS.works stamps on the right, on one slim line. The one-screen
 * slideshow and a game's signed-out page show the stamps in their own bottom bar instead
 * (Landing.tsx), so the footer stays hidden under them.
 */
export function SiteFooter({ signedIn }: { signedIn: boolean }) {
  return (
    <Footer className="site-footer" label="Kith.town">
      {/* The code of conduct is behind sign-in, like the rest of the app. */}
      {signedIn ? <Link to="/coc">Code of conduct</Link> : null}
      {/* Suggest or report sits on Account, behind sign-in (the five-a-day limit needs a name). */}
      {signedIn ? (
        <Link to="/account" hash="feedback">
          Suggest or report
        </Link>
      ) : null}
      {/* What's new lives in the signed-in shell, like the rest of the app. */}
      {signedIn ? <Link to="/changelog">What's new</Link> : null}
      <Link to="/about">About</Link>
      {/* The Worker serves the privacy page, so it is a plain link. */}
      <a href="/privacy">Privacy</a>
    </Footer>
  )
}
