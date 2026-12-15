import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { Button } from '@kithtown/ui/react/button'
import { Confirm } from '@kithtown/ui/react/confirm'
import { Status } from '@kithtown/ui/react/status'
import { useMe, useMyTables, useRosterEdit, useRosterMembers, type RosterMember } from '../api.ts'
import { PersonPick } from '../components/ServerPick.tsx'
import { GetJarvis } from '../components/GetJarvis.tsx'
import { SubmitButton } from '../components/SubmitButton.tsx'
import { TableFrame } from './TablePage.tsx'

/**
 * A table's Roster tab: who is on it, as GM or player, and the character each
 * plays. Whoever runs the table changes it; taking somebody off keeps what they
 * answered and attended. Ghosts (an old player still holding the role, or a bot)
 * keep their seat under Ghosts, where nothing that reaches the table finds them.
 */
export function RosterTab() {
  const { id } = useParams({ from: '/shell/dashboard/tables/$id/roster' })
  const members = useRosterMembers(id)
  const edit = useRosterEdit(id)
  const circleId = (useMyTables().data ?? []).find(t => t.id === id)?.circleId
  const me = useMe().data
  const myId = me?.signedIn ? me.user.id : undefined
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState<RosterMember | null>(null)
  const playing = (members.data ?? []).filter(m => !m.ghost)
  const ghosts = (members.data ?? []).filter(m => m.ghost)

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
            <span className="num">{playing.length}</span>
          </div>
          <div className="panel-body stack" style={{ gap: 16 }}>
            {playing.length ? (
              <ul className="people-list roster-list">
                {playing.map(m => (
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
              circleId={circleId}
              busy={edit.isPending}
              add={(userId, done) => edit.mutate({ userId, role: 'player' }, { onSuccess: done })}
            />
          </div>
        </section>
      ) : null}
      {ghosts.length ? (
        <Ghosts
          ghosts={ghosts}
          busy={edit.isPending}
          bringBack={m => edit.mutate({ userId: m.person.id, ghost: false })}
        />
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
  save: (edit: { role?: 'gm' | 'player'; characterName?: string | null; ghost?: boolean }) => void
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
        {member.role === 'player' ? (
          <Button type="button" disabled={busy} onClick={() => save({ ghost: true })}>
            Ghost
          </Button>
        ) : null}
        <Button type="button" disabled={busy} onClick={remove}>
          Take off
        </Button>
      </form>
    </li>
  )
}

/** Anybody in the server, found by name; a pasted id still works for somebody the search can't see. */
function AddMember({
  circleId,
  busy,
  add
}: {
  circleId: string | undefined
  busy: boolean
  add: (userId: string, done: () => void) => void
}) {
  return (
    <PersonPick
      circleId={circleId}
      id="add-member"
      label="Add a player"
      action="Add as a player"
      busy={busy}
      onPick={add}
    />
  )
}

/** Who holds a seat but no longer plays. Each can be brought back. */
function Ghosts({
  ghosts,
  busy,
  bringBack
}: {
  ghosts: RosterMember[]
  busy: boolean
  bringBack: (member: RosterMember) => void
}) {
  return (
    <section className="panel">
      <div className="panel-head label">
        <span>Ghosts</span>
        <span className="num">{ghosts.length}</span>
      </div>
      <div className="panel-body">
        <ul className="people-list">
          {ghosts.map(m => (
            <li key={m.person.id}>
              <span className="person">
                {m.person.avatarUrl ? (
                  <img src={m.person.avatarUrl} alt="" width={28} height={28} />
                ) : null}
                <span>{m.person.name}</span>
                {m.bot ? <Status tone="neutral">Bot</Status> : null}
              </span>
              <Button type="button" disabled={busy} onClick={() => bringBack(m)}>
                Bring back
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
