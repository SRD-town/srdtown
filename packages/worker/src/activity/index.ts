/**
 * A Discord Activity on the Worker: the launch, and the checked-in URL
 * Mappings. The sign-in is `createAuth`'s `activity` opt-in
 * (`@kithtown/worker/auth`); the browser half is `@kithtown/worker/activity/browser`.
 */

export type { ActivityMappings, CheckedMapping, ProbeResult, UrlMapping } from './mappings'
export { activityOrigin, browserMappings, mappingProblems, probeMappings } from './mappings'

type Assets = { fetch(request: Request): Promise<Response> }

/** Whether a request is Discord's launch of the Activity: the root, with its frame's ids in the query. */
export function isActivityLaunch(url: URL): boolean {
  return (
    url.pathname === '/' && url.searchParams.has('frame_id') && url.searchParams.has('instance_id')
  )
}

/** Where Discord's launch goes, and what the shell's HTML needs first. */
export type LaunchOptions = {
  /** The app's shell, served for the launch in place of the requested page (`/build/`). */
  appPath: string
  /** Changes the shell's HTML for the frame (hides the site's bar from the start, say). */
  rewrite?: ((html: string) => string) | undefined
}

/**
 * The answer for a request the Activity's root mapping may launch: the app's
 * shell for Discord's launch, else `null` (the caller serves it as usual).
 * Discord launches the Activity at the root mapping's `/` with its frame's
 * ids, so a site whose home page is not the app runs its Worker first there.
 */
export async function serveActivityLaunch(
  request: Request,
  assets: Assets,
  { appPath, rewrite }: LaunchOptions
): Promise<Response | null> {
  const url = new URL(request.url)
  if (!isActivityLaunch(url)) return null
  const shell = await assets.fetch(new Request(new URL(appPath, url), request))
  if (!shell.ok || rewrite === undefined) return shell
  const headers = new Headers(shell.headers)
  // The body changes length; the runtime recomputes it.
  headers.delete('content-length')
  headers.delete('etag')
  return new Response(rewrite(await shell.text()), { status: shell.status, headers })
}
