import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { Button } from '@kithtown/ui/react/button'
import { Confirm } from '@kithtown/ui/react/confirm'
import { useMe, useRosterEdit, useRosterMembers, type RosterMember } from '../api.ts'
import { GetJarvis } from '../components/GetJarvis.tsx'
import { SubmitButton } from '../components/SubmitButton.tsx'
import { TableFrame } from './TablePage.tsx'

/**
 * A table's Roster tab: who is on it, as GM or player, and the character each
 * plays. Whoever runs the table changes it; taking somebody off keeps what they
 * answered and attended.
 */
export function RosterTab() {
  const { id } = useParams({ from: '/shell/dashboard/tables/$id/roster' })
  const members = useRosterMembers(id)
  const edit = useRosterEdit(id)
  const me = useMe().data
  const myId = me?.signedIn ? me.user.id : undefined
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState<RosterMember | null>(null)

  return (
    <TableFrame id={id}>
      {members.isError ? (
        <div className="notice error">
          <p>{members.error.message}</p>
          <GetJarvis />
        </div>
      ) : null}
      {edit.isError ? (
        <div className="notice error" role="alert">
          <p>{edit.error.message}</p>
        </div>
      ) : null}
      {members.data ? (
        <section className="panel">
          <div className="panel-head label">
            <span>Who is on it</span>
            <span className="num">{members.data.length}</span>
          </div>
          <div className="panel-body stack" style={{ gap: 16 }}>
            {members.data.length ? (
              <ul className="people-list roster-list">
                {members.data.map(m => (
                  // Keyed by what it shows, so a save from elsewhere resets its boxes.
                  <Row
                    key={`${m.person.id}:${m.role}:${m.characterName ?? ''}`}
                    member={m}
                    busy={edit.isPending}
                    save={e => edit.mutate({ userId: m.person.id, ...e })}
                    remove={() => setLeaving(m)}
                  />
                ))}
              </ul>
            ) : (
              <p className="empty">Nobody is on it yet.</p>
            )}
            <AddMember
              busy={edit.isPending}
              add={(userId, done) => edit.mutate({ userId, role: 'player' }, { onSuccess: done })}
            />
          </div>
        </section>
      ) : null}
      <Confirm
        open={leaving !== null}
        heading={leaving ? `Take ${leaving.person.name} off?` : ''}
        message="What they answered and attended stays in its record."
        confirmLabel="Take them off"
        cancelLabel="Keep them"
        danger
        onStConfirm={() => {
          const who = leaving
          setLeaving(null)
          if (!who) return
          edit.mutate(
            { userId: who.person.id, remove: true },
            {
              onSuccess: () =>
                who.person.id === myId ? void navigate({ to: '/tables' }) : undefined
            }
          )
        }}
        onStCancel={() => setLeaving(null)}
      />
    </TableFrame>
  )
}

function Row({
  member,
  busy,
  save,
  remove
}: {
  member: RosterMember
  busy: boolean
  save: (edit: { role?: 'gm' | 'player'; characterName?: string | null }) => void
  remove: () => void
}) {
  const [character, setCharacter] = useState(member.characterName ?? '')
  const changed = character.trim() !== (member.characterName ?? '')
  return (
    <li>
      <span className="person">
        {member.person.avatarUrl ? (
          <img src={member.person.avatarUrl} alt="" width={28} height={28} />
        ) : null}
        <span>{member.person.name}</span>
      </span>
      <form
        className="row"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          if (changed) save({ characterName: character.trim() || null })
        }}
      >
        <select
          aria-label={`${member.person.name}'s role`}
          value={member.role}
          disabled={busy}
          onChange={e => save({ role: e.target.value as 'gm' | 'player' })}
        >
          <option value="player">Player</option>
          <option value="gm">GM</option>
        </select>
        <input
          aria-label={`${member.person.name}'s character`}
          placeholder="Their character"
          maxLength={100}
          value={character}
          onChange={e => setCharacter(e.target.value)}
        />
        {changed ? <SubmitButton disabled={busy}>Save</SubmitButton> : null}
        <Button type="button" disabled={busy} onClick={remove}>
          Take off
        </Button>
      </form>
    </li>
  )
}

/** Anybody by their Discord id: they may not have signed in yet. */
function AddMember({
  busy,
  add
}: {
  busy: boolean
  add: (userId: string, done: () => void) => void
}) {
  const [typed, setTyped] = useState('')
  return (
    <form
      className="row"
      style={{ alignItems: 'flex-end' }}
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        if (typed.trim()) add(typed.trim(), () => setTyped(''))
      }}
    >
      <div className="field" style={{ flex: '1 1 220px' }}>
        <label htmlFor="add-member-id">Add somebody by their Discord id</label>
        <input
          id="add-member-id"
          inputMode="numeric"
          value={typed}
          placeholder="Copy User ID, in Discord"
          onChange={e => setTyped(e.target.value)}
        />
      </div>
      <SubmitButton disabled={busy || !typed.trim()}>Add as a player</SubmitButton>
    </form>
  )
}
