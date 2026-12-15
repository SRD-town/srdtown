import { useState } from "react";
import { useServerParts, useServerPeople, type Person } from "../api.ts";

/**
 * Pickers for a circle's Discord server, so nobody copies an id out of
 * Discord's developer mode: its channels and roles as a list, its people found
 * by name. When Kith can't read the server (none connected yet, or the bot
 * lacks a permission), each falls back to a box for the id, as before.
 */

const ID = /^\d{15,22}$/;

export function ServerSelect({
  circleId,
  id,
  value,
  onChange,
  what,
  blank = "Not set",
}: {
  circleId: string | undefined;
  id: string;
  value: string;
  onChange: (value: string) => void;
  what: "channel" | "voice" | "role";
  blank?: string;
}) {
  const parts = useServerParts(circleId);
  const data = parts.data;
  if (!data?.connected) {
    return (
      <input
        id={id}
        value={value}
        inputMode="numeric"
        placeholder={parts.isLoading ? "" : `Its Discord ${what === "role" ? "role" : "channel"} id`}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  const options =
    what === "role"
      ? data.roles.map((r) => ({ id: r.id, label: `@${r.name}` }))
      : data.channels.filter((c) => c.voice === (what === "voice")).map((c) => ({ id: c.id, label: what === "voice" ? c.name : `#${c.name}` }));
  const known = value === "" || options.some((o) => o.id === value);
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{blank}</option>
      {known ? null : <option value={value}>Not in the server any more ({value})</option>}
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/**
 * Find somebody by the name they go by in the server, and pick them. A
 * Discord id pasted in still works, for anybody the search can't see.
 */
export function PersonPick({
  circleId,
  id,
  label,
  action,
  busy = false,
  onPick,
}: {
  circleId: string | undefined;
  id: string;
  label: string;
  action: string;
  busy?: boolean;
  onPick: (userId: string) => void;
}) {
  const [q, setQ] = useState("");
  const people = useServerPeople(circleId, q);
  const typed = q.trim();
  const pick = (who: string) => {
    onPick(who);
    setQ("");
  };
  const found: Person[] = people.data?.people ?? [];
  return (
    <div className="person-pick stack" style={{ gap: 6 }}>
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          value={q}
          autoComplete="off"
          placeholder="Start typing a name"
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {ID.test(typed) ? (
        <div className="row">
          <button type="button" className="btn" disabled={busy} onClick={() => pick(typed)}>
            {action}: Discord id {typed}
          </button>
        </div>
      ) : typed.length >= 2 ? (
        found.length ? (
          <ul className="person-pick-list" aria-label="People found">
            {found.map((p) => (
              <li key={p.id}>
                <span className="person-pick-name">
                  {p.avatarUrl ? <img src={p.avatarUrl} alt="" width="24" height="24" /> : null}
                  {p.name}
                </span>
                <button type="button" className="btn" disabled={busy} onClick={() => pick(p.id)}>
                  {action}
                </button>
              </li>
            ))}
          </ul>
        ) : people.isFetching ? null : (
          <p className="muted" style={{ fontSize: 13 }}>
            Nobody by that name in the server. Paste their Discord id instead.
          </p>
        )
      ) : null}
    </div>
  );
}
