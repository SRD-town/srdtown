import { useQuery } from '@tanstack/react-query'
import { SignIn, type SignInView } from '@kithtown/ui/react/sign-in'
import '@kithtown/ui/sign-in.css'

/**
 * The game sites that sign in through Kith (Sign in with Kith), by the name
 * their hand-off sends as `?site=` (`HAND_OFF_SITES` in src/hand-off-sites.ts).
 * The page then reads as that game's: its players never need Kith itself.
 */
/** The hand-off's address (`HAND_OFF_PATH` in src/console/hand-off.ts). */
const HAND_OFF = '/auth/hand-off/'

const SITES: Readonly<Record<string, string>> = {
  salvageunion: 'SalvageUnion.io',
  'duality-town': 'Duality.town'
}

/**
 * Kith's sign-in pages: the kit's shared one (`<st-sign-in>`), the same on
 * every site. Email and password make a Kith account without Discord; Discord
 * stays Kith's own sign-in (`/console/login`, which reads `to`).
 */
export function SignInPage({ view }: { view: SignInView }) {
  // Google once its client is set (`/auth/methods/`); email and Discord until then.
  const methods = useQuery({
    queryKey: ['sign-in-methods'],
    queryFn: async () => {
      const response = await fetch('/auth/methods/')
      return response.ok ? ((await response.json()) as { methods: string }).methods : null
    },
    staleTime: Number.POSITIVE_INFINITY
  })
  if (methods.isPending) return <main className="page" aria-busy="true" />
  return (
    <main className="page">
      <SignIn
        view={view}
        methods={methods.data ?? 'email discord'}
        site="Kith.town"
        sites={SITES}
        cookiePrefix="kith"
        signInHref="/sign-in/"
        signUpHref="/sign-up/"
        forgotHref="/forgot-password/"
        paths={{ discord: '/console/login' }}
        onStSignedIn={event => {
          // An account a game site sent here gets no pass until its address is
          // confirmed: it goes by its own page, which waits for that, or goes
          // straight on.
          if (!event.detail.to.startsWith(HAND_OFF)) return
          event.preventDefault()
          window.location.assign(`/signed-in/?${new URLSearchParams({ to: event.detail.to })}`)
        }}
      />
    </main>
  )
}
