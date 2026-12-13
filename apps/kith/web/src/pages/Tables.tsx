import { Link } from "@tanstack/react-router";
import { useMyTables, type TableToRun } from "../api.ts";
import { GetJarvis } from "../components/GetJarvis.tsx";

const STATE: Record<TableToRun["state"], string> = {
  RUNNING: "Running",
  FORMING: "Forming",
  HIATUS: "On hiatus",
  CONCLUDED: "Concluded",
};

/**
 * The dashboard's Tables: every table you may run, the ones you GM and every
 * table in a circle you run. Each opens to its own tabs, starting with what its
 * page says about it.
 */
export function Tables() {
  const tables = useMyTables();
  const rows = tables.data ?? [];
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
          {rows.map((table) => (
            <li key={table.id}>
              <Link to="/tables/$id" params={{ id: table.id }}>
                <span className="table-list-name">{table.name}</span>
                <span className="muted">
                  {STATE[table.state]} · {table.role === "gm" ? "You run it" : "Your circle's"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </main>
  );
}
