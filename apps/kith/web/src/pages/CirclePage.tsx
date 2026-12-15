import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@kithtown/ui/react/button'
import {
  useCircleOrganisers,
  useCircles,
  useMakeCircle,
  useMe,
  useOrganiserEdit,
  type Circle,
  type Person
} from '../api.ts'
import { CircleGames } from '../components/CircleGames.tsx'
import { GetJarvis } from '../components/GetJarvis.tsx'
import { SubmitButton } from '../components/SubmitButton.tsx'

/** The circles you run: the ones you own or organise, by Kith's word or your server's role. */
export function useCirclesIRun(): { circles: Circle[]; loaded: boolean } {
  const circles = useCircles()
  return {
    circles: (circles.data ?? []).filter(c => c.role !== 'member'),
    loaded: !circles.isPending
  }
}

/** `/circles`: straight to the one circle you run, or a pick of them, and a new one (`?new`). */
export function Circles() {
  const { circles, loaded } = useCirclesIRun()
  const starting =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('new')
  const expired =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('connect') === 'expired'
  if (circles.length === 1 && !starting && !expired)
    return <Navigate to="/circles/$id" params={{ id: circles[0]!.id }} replace />
  return (
    <main className="page dash-page">
      <div className="page-head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>Circles</h1>
        </div>
      </div>
      {expired ? (
        <p className="notice error" role="alert">
          That link to connect a server ran out, or was somebody else's. Start again from the
          circle's Settings.
        </p>
      ) : null}
      {loaded && circles.length === 0 ? <p className="empty">You don't run a circle yet.</p> : null}
      {circles.length ? (
        <ul className="table-list">
          {circles.map(circle => (
            <li key={circle.id}>
              <Link to="/circles/$id" params={{ id: circle.id }}>
                <span className="table-list-name">{circle.name}</span>
                <span className="muted">
                  {circle.role === 'owner' ? 'Yours' : 'You organise it'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {loaded ? <StartCircle /> : null}
    </main>
  )
}

/**
 * Start a circle: a name now, your Discord server next, from its Settings.
 * Anybody signed in may; a circle is one server's space, owned by whoever
 * started it.
 */
function StartCircle() {
  const make = useMakeCircle()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    make.mutate(name.trim(), {
      onSuccess: circle => void navigate({ to: '/circles/$id/settings', params: { id: circle.id } })
    })
  }
  return (
    <section className="panel">
      <div className="panel-head label">
        <span>Start a circle</span>
      </div>
      <form className="panel-body stack" style={{ gap: 8 }} onSubmit={submit}>
        <p className="muted">
          A circle is your group's space on Kith: one Discord server, its tables and its games. Name
          it, then connect your server.
        </p>
        <div className="row">
          <input
            value={name}
            maxLength={80}
            placeholder="Your group's name"
            aria-label="Circle name"
            onChange={e => setName(e.currentTarget.value)}
          />
          <SubmitButton variant="primary" disabled={make.isPending || !name.trim()}>
            Start it
          </SubmitButton>
        </div>
        {make.error ? (
          <p className="notice error" role="alert">
            {make.error.message}
          </p>
        ) : null}
      </form>
    </section>
  )
}

/**
 * One circle you run: its owner, and the organisers who run it beside them.
 * Anybody who runs it can let somebody else run it, or stop them, except the
 * last one left.
 */
export function CirclePage() {
  const { id } = useParams({ from: '/shell/dashboard/circles/$id' })
  // Keyed by the circle, so moving to another one starts afresh: no pick, typed id or error carried over.
  return <CircleBody key={id} id={id} />
}

/** A circle's head (its picker and name) and its tabs, around one tab's body. */
export function CircleFrame({ id, children }: { id: string; children: ReactNode }) {
  const { circles } = useCirclesIRun()
  const circle = circles.find(c => c.id === id)
  const navigate = useNavigate()
  return (
    <main className="page dash-page">
      <div className="page-head">
        <div className="stack" style={{ gap: 4 }}>
          {circles.length > 1 ? (
            <label className="muted" style={{ fontSize: 13 }}>
              Circle{' '}
              <select
                value={id}
                onChange={e =>
                  void navigate({ to: '/circles/$id', params: { id: e.target.value } })
                }
              >
                {circles.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <h1>{circle?.name ?? 'A circle'}</h1>
        </div>
        <div className="row">
          {circle && !circle.staging ? (
            <Button href={`/c/${encodeURIComponent(circle.slug)}`}>Its public page</Button>
          ) : null}
          {/* Up to five circles each: /circles?new is where another one starts. */}
          <Button href="/circles?new">Start a circle</Button>
        </div>
      </div>
      <nav aria-label="Circle" className="table-tabs">
        <Link
          to="/circles/$id"
          params={{ id }}
          activeOptions={{ exact: true }}
          activeProps={{ 'aria-current': 'page' }}
        >
          People and games
        </Link>
        <Link to="/circles/$id/settings" params={{ id }} activeProps={{ 'aria-current': 'page' }}>
          Settings
        </Link>
        <Link to="/circles/$id/changes" params={{ id }} activeProps={{ 'aria-current': 'page' }}>
          Changes
        </Link>
        <Link to="/circles/$id/signups" params={{ id }} activeProps={{ 'aria-current': 'page' }}>
          Sign-ups
        </Link>
      </nav>
      {children}
    </main>
  )
}

function CircleBody({ id }: { id: string }) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const me = useMe().data
  const myId = me?.signedIn ? me.user.id : undefined
  const organisers = useCircleOrganisers(id)
  const edit = useOrganiserEdit(id)
  const data = organisers.data

  return (
    <CircleFrame id={id}>
      {organisers.isError ? (
        <div className="notice error">
          <p>{organisers.error.message}</p>
          <GetJarvis />
        </div>
      ) : null}
      {edit.isError ? (
        <div className="notice error" role="alert">
          <p>{edit.error.message}</p>
        </div>
      ) : null}
      {data ? (
        <section className="panel">
          <div className="panel-head label">
            <span>Who runs it</span>
          </div>
          <div className="panel-body stack" style={{ gap: 16 }}>
            <p className="muted" style={{ fontSize: 13 }}>
              Whoever runs a circle can add its games, change its settings and answer for any of its
              tables.
              {data.role ? " Anybody holding its server's organiser role can too." : ''}
            </p>
            <ul className="people-list">
              {data.owner ? (
                <li>
                  <Face person={data.owner} />
                  <span className="muted">Owner</span>
                </li>
              ) : null}
              {data.organisers.map(person => (
                <li key={person.id}>
                  <Face person={person} />
                  <Button
                    type="button"
                    disabled={edit.isPending}
                    onClick={() =>
                      edit.mutate(
                        { userId: person.id, remove: true },
                        {
                          // Once you stop running it as Kith's organiser, the page is no longer
                          // yours to stay on: leave it for your other circles, or your inbox. (A
                          // holder of its server's role can open it again from Circle.)
                          onSuccess: () => {
                            if (person.id !== myId) return
                            const now =
                              client.getQueryData<{ circles: Circle[] }>(['circles'])?.circles ?? []
                            void navigate({
                              to: now.some(c => c.id !== id && c.role !== 'member')
                                ? '/circles'
                                : '/inbox'
                            })
                          }
                        }
                      )
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
            {data.organisers.length === 0 ? (
              <p className="empty">Nobody organises it beside its owner yet.</p>
            ) : null}
            <AddOrganiser
              candidates={data.candidates}
              busy={edit.isPending}
              add={(userId, done) => edit.mutate({ userId }, { onSuccess: done })}
            />
          </div>
        </section>
      ) : null}
      {data ? <CircleGames circleId={id} /> : null}
    </CircleFrame>
  )
}

function Face({ person }: { person: Person }) {
  return (
    <span className="person">
      {person.avatarUrl ? <img src={person.avatarUrl} alt="" width={28} height={28} /> : null}
      <span>{person.name}</span>
    </span>
  )
}

/** One of the people at its tables, or anybody by their Discord id (they may not have signed in yet). */
function AddOrganiser({
  candidates,
  busy,
  add
}: {
  candidates: Person[]
  busy: boolean
  add: (userId: string, done: () => void) => void
}) {
  const [picked, setPicked] = useState('')
  const [typed, setTyped] = useState('')
  const userId = typed.trim() || picked
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!userId) return
    // Cleared only once it's added, so a refused id is still there to fix.
    add(userId, () => {
      setPicked('')
      setTyped('')
    })
  }
  return (
    <form className="row" style={{ alignItems: 'flex-end' }} onSubmit={submit}>
      {candidates.length ? (
        <div className="field" style={{ flex: '1 1 220px' }}>
          <label htmlFor="add-organiser-pick">Somebody at its tables</label>
          <select
            id="add-organiser-pick"
            value={picked}
            onChange={e => {
              // One or the other: picking somebody clears a typed id.
              setPicked(e.target.value)
              setTyped('')
            }}
          >
            <option value="">Pick somebody</option>
            {candidates.map(person => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="field" style={{ flex: '1 1 220px' }}>
        <label htmlFor="add-organiser-id">
          {candidates.length ? 'Or their Discord id' : 'Their Discord id'}
        </label>
        <input
          id="add-organiser-id"
          inputMode="numeric"
          value={typed}
          placeholder="Copy User ID, in Discord"
          onChange={e => {
            setTyped(e.target.value)
            setPicked('')
          }}
        />
      </div>
      <SubmitButton disabled={busy || !userId}>Add organiser</SubmitButton>
    </form>
  )
}
