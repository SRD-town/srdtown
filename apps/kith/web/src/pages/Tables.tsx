import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useCircleGames, useMakeTable, useMyTables, type Circle, type TableToRun } from '../api.ts'
import { GetJarvis } from '../components/GetJarvis.tsx'
import { SubmitButton } from '../components/SubmitButton.tsx'
import { useCirclesIRun } from './CirclePage.tsx'

const STATE: Record<TableToRun['state'], string> = {
  RUNNING: 'Running',
  FORMING: 'Forming',
  HIATUS: 'On hiatus',
  CONCLUDED: 'Concluded'
}

/**
 * The dashboard's Tables: every table you may run, the ones you GM and every
 * table in a circle you run. Each opens to its own tabs, starting with what its
 * page says about it.
 */
export function Tables() {
  const tables = useMyTables()
  const rows = tables.data ?? []
  const { circles } = useCirclesIRun()
  return (
    <main className="page dash-page">
      <div className="page-head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>Tables</h1>
          <p className="muted" style={{ fontSize: 13 }}>
            The tables you run, and what their pages say.
          </p>
        </div>
      </div>
      {tables.isError ? (
        <div className="notice error">
          <p>{tables.error.message}</p>
          <GetJarvis />
        </div>
      ) : null}
      {tables.isSuccess && rows.length === 0 ? (
        <p className="empty">
          You don't run a table yet. <Link to="/games">See the games</Link>
        </p>
      ) : null}
      {rows.length ? (
        <ul className="table-list">
          {rows.map(table => (
            <li key={table.id}>
              <Link to="/tables/$id" params={{ id: table.id }}>
                <span className="table-list-name">{table.name}</span>
                <span className="muted">
                  {STATE[table.state]} · {table.role === 'gm' ? 'You run it' : "Your circle's"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {circles.length ? <MakeTable circles={circles} /> : null}
    </main>
  )
}

/**
 * A new table in a circle you run. It starts forming, taking sign-ups, and
 * opens on its Campaign tab, where the rest of how it runs is set.
 */
function MakeTable({ circles }: { circles: Circle[] }) {
  const [picked, setCircleId] = useState(circles[0]!.id)
  // The list can change under the form (a refetch, a circle no longer yours):
  // a pick that has gone falls back to the first circle still on it.
  const circleId = circles.some(c => c.id === picked) ? picked : circles[0]!.id
  const [name, setName] = useState('')
  const [pickedGame, setGameId] = useState('')
  const games = useCircleGames(circleId)
  // A game is kept only while it is one of the shown circle's games, so one
  // picked in a circle that has since left the list goes with it.
  const gameId = (games.data ?? []).some(g => g.id === pickedGame) ? pickedGame : ''
  const make = useMakeTable(circleId)
  const navigate = useNavigate()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    make.mutate(
      { name: name.trim(), ...(gameId ? { gameId } : {}) },
      { onSuccess: ({ id }) => void navigate({ to: '/tables/$id/campaign', params: { id } }) }
    )
  }
  return (
    <section className="panel">
      <div className="panel-head label">
        <span>Make a table</span>
      </div>
      <form className="panel-body stack" style={{ gap: 12 }} onSubmit={submit}>
        {make.isError ? (
          <p className="notice error" role="alert">
            {make.error.message}
          </p>
        ) : null}
        <div className="row" style={{ alignItems: 'flex-end' }}>
          {circles.length > 1 ? (
            <div className="field" style={{ flex: '1 1 160px' }}>
              <label htmlFor="make-circle">Circle</label>
              <select
                id="make-circle"
                value={circleId}
                onChange={e => {
                  setCircleId(e.target.value)
                  setGameId('')
                }}
              >
                {circles.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="field" style={{ flex: '2 1 220px' }}>
            <label htmlFor="make-name">Name</label>
            <input
              id="make-name"
              value={name}
              maxLength={100}
              onChange={e => setName(e.target.value)}
            />
          </div>
          <div className="field" style={{ flex: '1 1 160px' }}>
            <label htmlFor="make-game">Game</label>
            <select id="make-game" value={gameId} onChange={e => setGameId(e.target.value)}>
              <option value="">Not yet</option>
              {(games.data ?? []).map(g => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <SubmitButton disabled={make.isPending || !name.trim()}>Make it</SubmitButton>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>
          It starts forming, taking sign-ups. Its Campaign tab sets the rest.
        </p>
      </form>
    </section>
  )
}
