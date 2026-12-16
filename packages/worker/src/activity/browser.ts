/**
 * A Discord Activity in the browser: the site's own app, opened by Discord in
 * a frame on `<client id>.discordsays.com`.
 *
 * - **Launch**: Discord opens the frame with `frame_id` and `instance_id` in
 *   its query (`launchOf`); a page outside Discord has neither.
 * - **Sign-in**: the Embedded App SDK's `authorize` gives a code, the Worker
 *   trades it for a session and an access token (`createAuth`'s `activity`
 *   opt-in, `POST /auth/activity`), and `authenticate` takes the token. No
 *   sign-in screen: the player is already in Discord.
 * - **The frame**: Discord's proxy reaches only the hosts the portal's URL
 *   Mappings name (`mapActivityUrls`), and a link that leaves the app must
 *   open in the player's browser, not load into the frame (`activityLinkTarget`).
 * - **State**: who signed in, who else is in the Activity and how Discord
 *   shows the frame (`createActivityStore`, filled by `startActivity`).
 *
 * The SDK is never imported here: the site passes its own (`loadSdk`), so a
 * page outside Discord never loads it and a test drives a stand-in. The site
 * keeps its screens and words.
 */

import type { UrlMapping } from './mappings'

export type { UrlMapping }

/** Where the Worker answers the Activity's sign-in, unless the site moved it. */
export const ACTIVITY_AUTH_PATH = '/auth/activity/'

/** What Discord adds to the frame's address when it launches the Activity. */
export type ActivityLaunch = { frameId: string; instanceId: string }

/** The launch in the frame's query, or `null` for a page opened outside Discord. */
export function launchOf(search: string): ActivityLaunch | null {
  const query = new URLSearchParams(search)
  const frameId = query.get('frame_id')
  const instanceId = query.get('instance_id')
  return frameId && instanceId ? { frameId, instanceId } : null
}

/** Whether a page at this host is in an Activity's frame. */
export function inActivityFrame(hostname: string): boolean {
  return hostname.endsWith('.discordsays.com')
}

/** Someone in the Activity, as Discord names them. */
export type ActivityPerson = { id: string; name: string; avatarUrl: string }

/** How Discord is showing the frame (`ACTIVITY_LAYOUT_MODE_UPDATE`); it cannot be asked for. */
export type LayoutMode = 'focused' | 'pip' | 'grid'

/** Discord's layout code as a name; an unknown code reads as focused. */
export function layoutModeOf(code: number): LayoutMode {
  if (code === 1) return 'pip'
  if (code === 2) return 'grid'
  return 'focused'
}

/** A Discord user as the SDK hands it over, the fields read. */
export type SdkUser = {
  id: string
  username: string
  global_name?: string | null | undefined
  nickname?: string | undefined
  avatar?: string | null | undefined
}

/** A user's name and avatar, as the Activity shows them: nickname, display name, then username. */
export function personOf(user: SdkUser): ActivityPerson {
  const name = user.nickname || user.global_name || user.username
  const avatarUrl = user.avatar
    ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64`
    : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(user.id) >> 22n) % 6n)}.png`
  return { id: user.id, name, avatarUrl }
}

/** The slice of the Embedded App SDK's `DiscordSDK` the sign-in drives. */
export type SdkForSignIn = {
  ready(): Promise<void>
  commands: {
    authorize(args: {
      client_id: string
      response_type: 'code'
      state: string
      prompt: 'none'
      scope: ('identify' | 'guilds')[]
    }): Promise<{ code: string }>
    authenticate(args: { access_token: string }): Promise<{ user: SdkUser }>
  }
}

/** Why a sign-in stopped, in the words the site gave (`refused`). */
export class ActivitySignInError extends Error {}

/** The Worker's client id for the SDK (`GET` on the sign-in path); `null` where sign-in is not set up. */
export async function activityClientId(
  path: string = ACTIVITY_AUTH_PATH,
  fetcher: typeof fetch = fetch
): Promise<string | null> {
  const res = await fetcher(path, { headers: { accept: 'application/json' } })
  if (!res.ok) return null
  // A site without the opt-in may answer its HTML shell here: that is unset too.
  const body = (await res.json().catch(() => null)) as { clientId?: unknown } | null
  return typeof body?.clientId === 'string' ? body.clientId : null
}

/** How `signInActivity` reaches the Worker and what it says when the Worker refuses. */
export type SignInOptions = {
  /** The Worker's sign-in path; `ACTIVITY_AUTH_PATH` unless the site moved it. */
  path?: string | undefined
  /** The words an `ActivitySignInError` carries when the Worker refuses the code. */
  refused: string
  fetcher?: typeof fetch | undefined
}

/**
 * Signs the player in: the SDK's handshake, its `authorize` (only `identify`:
 * Discord asks the player once, then never again), the Worker's trade, and
 * `authenticate`. Answers who signed in; the session is the frame's cookie.
 */
export async function signInActivity(
  sdk: SdkForSignIn,
  clientId: string,
  { path = ACTIVITY_AUTH_PATH, refused, fetcher = fetch }: SignInOptions
): Promise<ActivityPerson> {
  await sdk.ready()
  const { code } = await sdk.commands.authorize({
    client_id: clientId,
    response_type: 'code',
    state: '',
    prompt: 'none',
    scope: ['identify']
  })
  const res = await fetcher(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code }),
    credentials: 'include'
  })
  if (!res.ok) throw new ActivitySignInError(refused)
  const body = (await res.json().catch(() => null)) as { accessToken?: unknown } | null
  const accessToken = body?.accessToken
  if (typeof accessToken !== 'string') throw new ActivitySignInError(refused)
  const { user } = await sdk.commands.authenticate({ access_token: accessToken })
  return personOf(user)
}

/** The SDK's `patchUrlMappings`, the options read. */
export type PatchUrlMappings = (
  mappings: UrlMapping[],
  options?: { patchSrcAttributes?: boolean }
) => void

/**
 * In the frame, sends requests and `src` attributes for each mapped host
 * through its URL Mapping, the only way Discord's proxy lets them in. Outside
 * the frame it does nothing and loads nothing. Pass the mappings other than
 * the root (`/`): the frame's own origin is already the root's.
 */
export async function mapActivityUrls(
  hostname: string,
  mappings: readonly UrlMapping[],
  loadPatch: () => Promise<PatchUrlMappings>
): Promise<boolean> {
  const hosts = mappings.filter(m => m.prefix !== '/')
  if (!inActivityFrame(hostname) || hosts.length === 0) return false
  const patch = await loadPatch()
  patch([...hosts], { patchSrcAttributes: true })
  return true
}

/** Where a pressed link goes in the Activity. */
export type ActivityLinkTarget = { kind: 'route'; path: string } | { kind: 'outside'; url: string }

/**
 * Where a pressed link goes in the Activity: a route of the app (`isRoute`
 * reads the pathname), or a page outside it, made absolute on the site (the
 * frame's own origin is Discord's proxy, which a browser outside Discord
 * cannot open). A link to the site's own origin counts as the frame's.
 * `null` for a link that is neither, such as `mailto:`. Links under a
 * non-root URL Mapping (`/art/…`) are the site's to rewrite first.
 */
export function activityLinkTarget(
  href: string,
  frameOrigin: string,
  siteOrigin: string,
  isRoute: (pathname: string) => boolean
): ActivityLinkTarget | null {
  let url: URL
  try {
    url = new URL(href, frameOrigin)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const site = new URL(siteOrigin).origin
  // The frame's own origin and the site's are one app: a canonical link to
  // the site still routes inside the frame.
  if (url.origin !== frameOrigin && url.origin !== site) return { kind: 'outside', url: url.href }
  const path = `${url.pathname}${url.search}${url.hash}`
  if (isRoute(url.pathname)) return { kind: 'route', path }
  return { kind: 'outside', url: `${site}${path}` }
}

/** The signed-in Activity. */
export type ActivityState = {
  me: ActivityPerson
  people: readonly ActivityPerson[]
  layout: LayoutMode
  /** The channel Discord launched the Activity in; null outside one (or in a stand-in). */
  channelId?: string | null | undefined
  /** Discord's id for this run of the Activity. */
  instanceId?: string | null | undefined
  /** Opens a page in the player's browser, outside Discord (the SDK's `openExternalLink`). */
  openOutside: (url: string) => void
}

/** A store a framework subscribes to (React's `useSyncExternalStore`, a Lit controller). */
export type ActivityStore = {
  subscribe(listener: () => void): () => void
  get(): ActivityState | null
  /** The Activity signed in: the app runs as the Activity from here on. */
  start(next: ActivityState): void
  /** The Activity is over: the app is the site again (a test's clean slate). */
  stop(): void
  /** Who is in the Activity, or how Discord shows it, changed. */
  update(patch: Partial<Pick<ActivityState, 'people' | 'layout'>>): void
}

/** An empty Activity store: `null` until `start`. */
export function createActivityStore(): ActivityStore {
  let state: ActivityState | null = null
  const listeners = new Set<() => void>()
  const emit = (): void => {
    for (const listener of listeners) listener()
  }
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    get: () => state,
    start(next) {
      state = next
      emit()
    },
    stop() {
      state = null
      emit()
    },
    update(patch) {
      if (state === null) return
      state = { ...state, ...patch }
      emit()
    }
  }
}

type Participants = { participants: SdkUser[] }
/** The SDK events the Activity hears. */
type ActivityEvent = 'ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE' | 'ACTIVITY_LAYOUT_MODE_UPDATE'
type LayoutUpdate = { layout_mode: number }

/** The slice of a `DiscordSDK` instance `startActivity` drives. */
export type ActivitySdk = SdkForSignIn & {
  channelId: string | null
  instanceId: string
  commands: SdkForSignIn['commands'] & {
    openExternalLink(args: { url: string }): Promise<unknown>
    getActivityInstanceConnectedParticipants(): Promise<Participants>
  }
  // Methods, so the SDK's generic, event-typed listeners fit.
  subscribe(
    event: ActivityEvent,
    listener: (data: Participants & LayoutUpdate) => void
  ): Promise<unknown>
  unsubscribe(
    event: ActivityEvent,
    listener: (data: Participants & LayoutUpdate) => void
  ): Promise<unknown>
}

/** What `startActivity` needs: the SDK, the words and where to put the Activity. */
export type StartOptions = {
  store: ActivityStore
  /** Makes the SDK for a client id: `new DiscordSDK(id)` from a dynamic import. */
  loadSdk: (clientId: string) => Promise<ActivitySdk>
  /** The words for each way the sign-in can stop. */
  words: {
    /** The Worker has no Discord application set up. */
    unset: string
    /** The Worker refused the SDK's code. */
    refused: string
    /** Anything else, when the error has no message. */
    wentWrong: string
  }
  /** Told why the sign-in stopped, in `words`, or the error's own message. */
  onStopped: (reason: string) => void
  path?: string | undefined
  fetcher?: typeof fetch | undefined
  /** Told what went wrong: a refused link, a failed sign-in. `console.error` unless given. */
  report?: ((message: string, err: unknown) => void) | undefined
}

const LISTENERS = (
  onPeople: (data: Participants) => void,
  onLayout: (data: LayoutUpdate) => void
): [ActivityEvent, (data: Participants & LayoutUpdate) => void][] => [
  ['ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE', onPeople],
  ['ACTIVITY_LAYOUT_MODE_UPDATE', onLayout]
]

/**
 * Runs the Activity: the client id, the SDK, the sign-in, then the store
 * started with who signed in, kept current with who is in the Activity and
 * how Discord shows it. Answers the clean-up (unsubscribes; the store is
 * left as it is).
 */
export function startActivity(options: StartOptions): () => void {
  const { store, loadSdk, words, onStopped, path, fetcher } = options
  const report = options.report ?? ((message, err) => console.error(message, err))
  let sdk: ActivitySdk | null = null
  let stopped = false
  const onPeople = ({ participants }: Participants): void =>
    store.update({ people: participants.map(personOf) })
  const onLayout = ({ layout_mode }: LayoutUpdate): void =>
    store.update({ layout: layoutModeOf(layout_mode) })

  const stop = (err: unknown): void => {
    report('Activity sign-in failed', err)
    // Only the sign-in's own refusal carries the site's words; anything else
    // (a dropped network, an SDK error) reads as the site's `wentWrong`.
    onStopped(err instanceof ActivitySignInError && err.message ? err.message : words.wentWrong)
  }

  void (async () => {
    let signedIn: ActivitySdk
    let me: ActivityPerson
    try {
      const clientId = await activityClientId(path, fetcher)
      if (clientId === null) {
        if (!stopped) onStopped(words.unset)
        return
      }
      signedIn = await loadSdk(clientId)
      if (stopped) return
      me = await signInActivity(signedIn, clientId, { path, refused: words.refused, fetcher })
    } catch (err) {
      if (!stopped) stop(err)
      return
    }
    // Cleaned up while Discord signed the player in: nothing starts.
    if (stopped) return
    sdk = signedIn
    store.start({
      me,
      people: [me],
      layout: 'focused',
      channelId: signedIn.channelId ?? null,
      instanceId: signedIn.instanceId,
      openOutside: url => {
        signedIn.commands.openExternalLink({ url }).catch((err: unknown) => {
          // The player said no to leaving, or Discord refused: either way
          // the frame stays where it is, and the refusal is reported.
          report('Activity link refused', err)
        })
      }
    })
    // Signed in: from here a failure costs only the live faces or layout,
    // never the Activity, so it is reported and the Activity runs on.
    try {
      const present = await signedIn.commands.getActivityInstanceConnectedParticipants()
      if (!stopped) onPeople(present)
    } catch (err) {
      report('Activity participants unread', err)
    }
    for (const [event, listener] of LISTENERS(onPeople, onLayout)) {
      if (stopped) return
      await signedIn.subscribe(event, listener).catch((err: unknown) => {
        report(`Activity could not hear ${event}`, err)
      })
      // Cleaned up while this one was being heard: the clean-up's own
      // unsubscribe may have gone first, so this one goes again.
      if (stopped) void signedIn.unsubscribe(event, listener)
    }
  })()

  return () => {
    stopped = true
    void sdk?.unsubscribe('ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE', onPeople)
    void sdk?.unsubscribe('ACTIVITY_LAYOUT_MODE_UPDATE', onLayout)
  }
}
