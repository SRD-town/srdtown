import { Navigate, useParams } from '@tanstack/react-router'
import { Button } from '@kithtown/ui/react/button'
import { useInvite, useJoinInvite, useMe } from '../api.ts'
import { GetJarvis } from '../components/GetJarvis.tsx'
import { signInHref } from '../signin.ts'

/**
 * `/invite/<code>`: a table's invite link. Anybody may open it and see whose
 * table it is; signed in with Discord, one press takes a player's seat, and
 * the table's page opens. Signed out, sign-in comes back here.
 */
export function Invite() {
  const { code } = useParams({ from: '/invite/$code' })
  const me = useMe()
  const invite = useInvite(code)
  const join = useJoinInvite(code)

  if (join.data) {
    return <Navigate to="/games/$slug" params={{ slug: join.data.campaignId }} replace />
  }
  if (me.isPending || invite.isPending) return null

  return (
    <main className="page">
      {invite.isError ? (
        <>
          <h1>This invite doesn’t open</h1>
          <p className="muted">{invite.error.message}</p>
          <GetJarvis />
        </>
      ) : (
        <>
          <h1>Join {invite.data.campaign.name}</h1>
          <p className="muted">
            {invite.data.gm ? `${invite.data.gm} invited you to play.` : 'You’re invited to play.'}{' '}
            Joining puts you on its roster as a player.
          </p>
          {join.isError ? (
            <p className="notice error" role="alert">
              {join.error.message}
            </p>
          ) : null}
          {me.data?.signedIn ? (
            <Button variant="primary" disabled={join.isPending} onClick={() => join.mutate()}>
              Join as a player
            </Button>
          ) : (
            <Button variant="primary" href={signInHref()}>
              Sign in with Discord to join
            </Button>
          )}
        </>
      )}
    </main>
  )
}
