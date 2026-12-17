import { sendView } from './views.ts'
import {
  Navigate,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect
} from '@tanstack/react-router'
import { useState } from 'react'
import { Header } from './components/Header.tsx'
import { SiteFooter } from './components/SiteFooter.tsx'
import { Home } from './pages/Home.tsx'
import { Games } from './pages/Games.tsx'
import { GameHome } from './pages/GameHome.tsx'
import { Join } from './pages/Join.tsx'
import { Invite } from './pages/Invite.tsx'
import { Agenda } from './pages/Agenda.tsx'
import { Account } from './pages/Account.tsx'
import { Landing } from './pages/Landing.tsx'
import { useMe } from './api.ts'
import { Table } from './pages/Table.tsx'
import { CirclePublic } from './pages/CirclePublic.tsx'
import { Front as PublicFront } from './pages/Front.tsx'
import { People } from './pages/People.tsx'
import { RemindersTab } from './pages/RemindersTab.tsx'
import { SurveysTab } from './pages/SurveysTab.tsx'
import { SurveyPage } from './pages/SurveyPage.tsx'
import { GameKnowledgePage, TableKnowledgePage } from './pages/KnowledgePage.tsx'
import { Broken, NotFound } from './pages/NotFound.tsx'
import { WhatsNew } from './pages/WhatsNew.tsx'
import { About } from './pages/About.tsx'
import { Rules } from './pages/Rules.tsx'
import { Dashboard } from './components/Dashboard.tsx'
import { Inbox } from './pages/Inbox.tsx'
import { Tables } from './pages/Tables.tsx'
import { CirclePage, Circles } from './pages/CirclePage.tsx'
import { SessionTab } from './pages/SessionTab.tsx'
import { CircleChangesTab, CircleSettingsTab, CircleSignupsTab } from './pages/CircleAdmin.tsx'
import { TablePage } from './pages/TablePage.tsx'
import { TableSessions } from './pages/TableSessions.tsx'
import { CampaignTab } from './pages/CampaignTab.tsx'
import { RosterTab } from './pages/RosterTab.tsx'
import { RecordTab } from './pages/RecordTab.tsx'
import { SignInPage } from './pages/SignIn.tsx'
import { SignedIn } from './pages/SignedIn.tsx'

/**
 * Every page here wears the site header, and every one of them is for people
 * who have signed in. Signed out, the only pages are the front page, the
 * slideshow, a circle's public page and each game's own page, as somebody not
 * on it sees it. Anything else goes to the nearest of them
 * rather than showing the app around it.
 */
function Shell() {
  const me = useMe()
  if (me.isPending) return null
  if (!me.data?.signedIn) return <PublicOnly />
  return (
    <>
      <Header />
      <Outlet />
    </>
  )
}

function PublicOnly() {
  // Read once: while the redirect below is under way the router's location is
  // already the target, and reading it again would send it on to "/".
  const [path] = useState(() => window.location.pathname)
  const game = path.match(/^\/(?:games|table\/campaign)\/([^/]+)/)
  if (game)
    return <Navigate to="/games/$slug" params={{ slug: decodeURIComponent(game[1]!) }} replace />
  return <Navigate to="/" replace />
}

/** Every page, then the site footer under it once Kith knows who is looking. */
function Root() {
  const me = useMe()
  return (
    <>
      <Outlet />
      {me.isPending ? null : <SiteFooter signedIn={me.data?.signedIn === true} />}
    </>
  )
}

const rootRoute = createRootRoute({
  component: Root,
  notFoundComponent: NotFound,
  errorComponent: Broken
})
const shell = createRoute({ getParentRoute: () => rootRoute, id: 'shell', component: Shell })

/**
 * The front page. Signed out, it says what Kith is and starts a circle (the
 * slideshow of Kith's own games is at /slideshow). Signed in, it is the usual
 * home with the site header.
 */
function Front() {
  const me = useMe()
  if (me.isPending) return <div className="page" aria-busy="true" />
  if (!me.data?.signedIn) return <PublicFront />
  return (
    <>
      <Header />
      <Home />
    </>
  )
}

const home = createRoute({ getParentRoute: () => rootRoute, path: '/', component: Front })
/** There is no searching for a game any more: the games are the hub. Old links land there. */
const find = createRoute({
  getParentRoute: () => shell,
  path: '/find',
  beforeLoad: () => {
    throw redirect({ to: '/games', replace: true })
  }
})
const games = createRoute({ getParentRoute: () => shell, path: '/games', component: Games })
/** A home base is full screen at the top, so it brings its own header. */
const gameHome = createRoute({
  getParentRoute: () => rootRoute,
  path: '/games/$slug',
  component: GameHome
})

/** A new page arrives with the title typed on the home base. */
const titleSearch = (search: Record<string, unknown>): { title?: string } =>
  typeof search.title === 'string' ? { title: search.title } : {}

const gamePage = createRoute({
  getParentRoute: () => shell,
  path: '/games/$slug/$page',
  component: GameKnowledgePage,
  validateSearch: titleSearch
})
/** The signed-in frame: the dashboard's pages, side by side under the site header. */
const dashboard = createRoute({
  getParentRoute: () => shell,
  id: 'dashboard',
  component: Dashboard
})
const inbox = createRoute({ getParentRoute: () => dashboard, path: '/inbox', component: Inbox })

/** The agenda as a list or a month; `month` is YYYY-MM. Anything else reads as the list. */
export interface AgendaSearch {
  view?: 'list' | 'month'
  month?: string
}
const agendaSearch = (search: Record<string, unknown>): AgendaSearch => ({
  ...(search.view === 'month' ? { view: 'month' as const } : {}),
  ...(typeof search.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(search.month)
    ? { month: search.month }
    : {})
})
const agenda = createRoute({
  getParentRoute: () => dashboard,
  path: '/agenda',
  component: Agenda,
  validateSearch: agendaSearch
})
/** The tables you run, and each one's tabs: what its page says first. */
const tables = createRoute({ getParentRoute: () => dashboard, path: '/tables', component: Tables })
/** Everybody at the tables you run. */
const people = createRoute({ getParentRoute: () => dashboard, path: '/people', component: People })
const tableSessions = createRoute({
  getParentRoute: () => dashboard,
  path: '/tables/$id',
  component: TableSessions
})
const tablePage = createRoute({
  getParentRoute: () => dashboard,
  path: '/tables/$id/page',
  component: TablePage
})
const campaignTab = createRoute({
  getParentRoute: () => dashboard,
  path: '/tables/$id/campaign',
  component: CampaignTab
})
const rosterTab = createRoute({
  getParentRoute: () => dashboard,
  path: '/tables/$id/roster',
  component: RosterTab
})
const recordTab = createRoute({
  getParentRoute: () => dashboard,
  path: '/tables/$id/record',
  component: RecordTab
})
const remindersTab = createRoute({
  getParentRoute: () => dashboard,
  path: '/tables/$id/reminders',
  component: RemindersTab
})
const surveysTab = createRoute({
  getParentRoute: () => dashboard,
  path: '/tables/$id/surveys',
  component: SurveysTab
})
/** A survey your GM sent you, from the Inbox or the DM. */
const survey = createRoute({
  getParentRoute: () => dashboard,
  path: '/surveys/$id',
  component: SurveyPage
})
const sessionTab = createRoute({
  getParentRoute: () => dashboard,
  path: '/tables/$id/sessions/$sessionId',
  component: SessionTab
})
/** The circles you run, and each one's organisers. */
const circles = createRoute({
  getParentRoute: () => dashboard,
  path: '/circles',
  component: Circles
})
const circlePage = createRoute({
  getParentRoute: () => dashboard,
  path: '/circles/$id',
  component: CirclePage
})
const circleSettings = createRoute({
  getParentRoute: () => dashboard,
  path: '/circles/$id/settings',
  component: CircleSettingsTab
})
const circleChanges = createRoute({
  getParentRoute: () => dashboard,
  path: '/circles/$id/changes',
  component: CircleChangesTab
})
const circleSignups = createRoute({
  getParentRoute: () => dashboard,
  path: '/circles/$id/signups',
  component: CircleSignupsTab
})
const coc = createRoute({ getParentRoute: () => shell, path: '/coc', component: Rules })
/** What's new: Kith's changes, a day at a time. */
const whatsNew = createRoute({
  getParentRoute: () => shell,
  path: '/changelog',
  component: WhatsNew
})
/** The rules' first address, kept for links already shared. */
const rules = createRoute({
  getParentRoute: () => shell,
  path: '/rules',
  beforeLoad: () => {
    throw redirect({ to: '/coc', replace: true })
  }
})
/** Your account. `/profile` was its address before the dashboard: it still answers. */
const account = createRoute({
  getParentRoute: () => dashboard,
  path: '/account',
  component: Account
})
const profile = createRoute({
  getParentRoute: () => shell,
  path: '/profile',
  beforeLoad: () => {
    throw redirect({ to: '/account', replace: true })
  }
})
const table = createRoute({
  getParentRoute: () => shell,
  path: '/table/$kind/$id',
  component: Table
})
const knowledge = createRoute({
  getParentRoute: () => shell,
  path: '/table/$kind/$id/$slug',
  component: TableKnowledgePage,
  validateSearch: titleSearch
})

/** The slideshow of Kith's own games, for anyone; signed in, the header links here. */
const slideshow = createRoute({
  getParentRoute: () => rootRoute,
  path: '/slideshow',
  component: Landing
})

/**
 * About: who makes Kith.town, Jrvs's shared bio. Open to everyone, so it is
 * outside the shell (which sends a signed-out visitor to the front page).
 */
const aboutPage = createRoute({ getParentRoute: () => rootRoute, path: '/about', component: About })

/** A circle's public page: anybody may read it, signed in or not, so it is outside the shell. */
const circlePublic = createRoute({
  getParentRoute: () => rootRoute,
  path: '/c/$slug',
  component: CirclePublic
})
/**
 * A join link used to open a separate splash page. There is no splash now: a
 * game's join link is just its page, so links already shared in Discord land
 * there.
 */
const join = createRoute({
  getParentRoute: () => rootRoute,
  path: '/join/$kind/$id',
  component: Join
})

/** A table's invite link: anybody may open it, so it is outside the shell; joining needs sign-in. */
const invite = createRoute({
  getParentRoute: () => rootRoute,
  path: '/invite/$code',
  component: Invite
})

/**
 * The sign-in pages, open to everyone: sign in, create an account, forgot and
 * reset password, confirm an email. The emails link to the last two.
 */
const signInPages = (
  [
    ['/sign-in', 'sign-in'],
    ['/sign-up', 'sign-up'],
    ['/forgot-password', 'forgot'],
    ['/reset-password', 'reset'],
    ['/verify-email', 'verify']
  ] as const
).map(([path, view]) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path,
    component: () => <SignInPage view={view} />
  })
)

/** An account made with email or Google: who it is, sign out, delete it. */
const signedIn = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signed-in',
  component: SignedIn
})

const routeTree = rootRoute.addChildren([
  shell.addChildren([
    find,
    games,
    gamePage,
    dashboard.addChildren([
      inbox,
      agenda,
      tables,
      people,
      tableSessions,
      tablePage,
      campaignTab,
      rosterTab,
      recordTab,
      remindersTab,
      surveysTab,
      survey,
      sessionTab,
      circles,
      circlePage,
      circleSettings,
      circleChanges,
      circleSignups,
      account
    ]),
    coc,
    whatsNew,
    rules,
    profile,
    table,
    knowledge
  ]),
  home,
  slideshow,
  gameHome,
  circlePublic,
  aboutPage,
  join,
  invite,
  signedIn,
  ...signInPages
])

export const router = createRouter({ routeTree, defaultPreload: 'intent' })

router.subscribe('onResolved', ({ toLocation }) => sendView(toLocation.pathname))

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
