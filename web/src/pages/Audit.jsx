import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useSession } from '../session.jsx';

export default function Audit() {
  const { can } = useSession();
  const [events, setEvents] = useState(null);
  const [filter, setFilter] = useState('');

  useEffect(() => { api.audit().then((d) => setEvents(d.events)).catch(() => setEvents([])); }, []);

  const filtered = events?.filter((e) => {
    if (!filter) return true;
    const f = filter.toLowerCase();
    return [e.type, e.actor, e.role, e.summary, e.caseId].filter(Boolean).join(' ').toLowerCase().includes(f);
  });

  return (
    <div>
      <div className="page-header">
        <h1>Audit trail</h1>
        <div className="page-sub">Append-only log of every system and human action. Events are scoped per case but also queryable system-wide.</div>
      </div>

      <div className="filters">
        <input className="search-input" placeholder="Filter by case ID, actor, type…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        {can('export_audit') ? <a className="btn" href="/api/audit/export.json">Export full audit JSON</a> :
          <span className="muted">Export restricted to Compliance Reviewer / Admin roles.</span>}
      </div>

      {!filtered ? <div className="loading">Loading…</div> :
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Time</th><th>Case</th><th>Type</th><th>Actor</th><th>Role</th><th>Summary</th></tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id}>
                  <td className="muted">{new Date(e.ts).toLocaleString()}</td>
                  <td>{e.caseId ? <Link className="link" to={`/cases/${e.caseId}`}>{e.caseId}</Link> : <span className="muted">—</span>}</td>
                  <td>{e.type}</td>
                  <td>{e.actor}</td>
                  <td>{e.role}</td>
                  <td>{e.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      }
    </div>
  );
}
