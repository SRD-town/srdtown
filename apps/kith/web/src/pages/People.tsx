import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { DataTable } from '@kithtown/ui/react/data-table'
import { Status } from '@kithtown/ui/react/status'
import { usePeople, type PersonAtYourTables } from '../api.ts'
import { initials, onDay } from '../format.ts'
import { GetJarvis } from '../components/GetJarvis.tsx'

const DMS: Record<
  PersonAtYourTables['dms'],
  { label: string; tone: 'success' | 'danger' | 'neutral' }
> = {
  open: { label: 'Open', tone: 'success' },
  closed: { label: 'Closed', tone: 'danger' },
  unknown: { label: 'Not tried', tone: 'neutral' }
}

/**
 * The dashboard's People: everybody at the tables you run, with how often they
 * came, when they last couldn't, whether the bot reaches them, and who they
 * play. Information for whoever runs the table, never a consequence.
 */
export function People() {
  const people = usePeople()
  const [find, setFind] = useState('')
  const query = find.trim().toLowerCase()
  const rows = (people.data ?? []).filter(
    p =>
      !query ||
      p.person.name.toLowerCase().includes(query) ||
      p.characters.some(c => c.toLowerCase().includes(query))
  )
  return (
    <main className="page dash-page">
      <div className="page-head">
        <h1>People</h1>
        {people.data?.length ? (
          <div className="field" style={{ width: 260 }}>
            <input
              aria-label="Find someone"
              placeholder="Find someone"
              value={find}
              onChange={e => setFind(e.target.value)}
            />
          </div>
        ) : null}
      </div>
      {people.isError ? (
        <div className="notice error">
          <p>{people.error.message}</p>
          <GetJarvis />
        </div>
      ) : null}
      {people.isSuccess && people.data.length === 0 ? (
        <p className="empty">Nobody sits at a table you run yet.</p>
      ) : null}
      {people.data?.length ? (
        <DataTable>
          <table>
            <thead>
              <tr>
                <th>Person</th>
                <th>Tables</th>
                <th>Attendance</th>
                <th>Last out</th>
                <th>DMs</th>
                <th>Characters</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <PersonRow key={row.person.id} row={row} />
              ))}
            </tbody>
          </table>
        </DataTable>
      ) : null}
      {people.data?.length && rows.length === 0 ? (
        <p className="muted">Nobody here by that name.</p>
      ) : null}
    </main>
  )
}

function PersonRow({ row }: { row: PersonAtYourTables }) {
  const dms = row.botDms ? DMS[row.dms] : { label: 'Turned off', tone: 'neutral' as const }
  return (
    <tr>
      <td>
        <span className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
          <span className="avatar" style={{ width: 28, height: 28, fontSize: 11 }}>
            {row.person.avatarUrl ? (
              <img src={row.person.avatarUrl} alt="" />
            ) : (
              initials(row.person.name)
            )}
          </span>
          <strong>{row.person.name}</strong>
        </span>
      </td>
      <td>
        {row.tables.map((table, i) => (
          <span key={table.id}>
            {i ? ', ' : ''}
            <Link to="/tables/$id" params={{ id: table.id }}>
              {table.name}
            </Link>
            {table.role === 'gm' ? ' (GM)' : ''}
          </span>
        ))}
      </td>
      <td className="num">
        {row.played ? (
          `${row.attended} of ${row.played}`
        ) : (
          <span className="muted">Nothing played yet</span>
        )}
      </td>
      <td className="muted">
        {row.lastOut
          ? `${onDay(row.lastOut.startsAt)}${row.lastOut.note ? `, “${row.lastOut.note}”` : ''}`
          : 'Never'}
      </td>
      <td>
        <Status tone={dms.tone}>{dms.label}</Status>
      </td>
      <td className="muted">{row.characters.length ? row.characters.join(', ') : '–'}</td>
    </tr>
  )
}
