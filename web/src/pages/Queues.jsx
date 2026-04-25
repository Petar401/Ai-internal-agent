import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import RiskBadge, { StatusBadge } from '../components/RiskBadge.jsx';

export default function Queues() {
  const [rules, setRules] = useState(null);
  const [cases, setCases] = useState(null);

  useEffect(() => { api.rules().then(setRules).catch(() => {}); }, []);
  useEffect(() => { api.listCases().then((d) => setCases(d.cases)).catch(() => setCases([])); }, []);

  if (!rules || !cases) return <div className="loading">Loading…</div>;

  const byQueue = {};
  for (const id of Object.keys(rules.queues)) byQueue[id] = [];
  for (const c of cases) {
    if (!byQueue[c.routing.queue]) byQueue[c.routing.queue] = [];
    byQueue[c.routing.queue].push(c);
  }

  return (
    <div>
      <div className="page-header">
        <h1>Queue dashboard</h1>
        <div className="page-sub">Supervisor view: cases grouped by their proposed or final routing queue, including the manual review queue.</div>
      </div>
      <div className="queue-grid">
        {Object.entries(rules.queues).map(([id, def]) => {
          const list = byQueue[id] ?? [];
          return (
            <div key={id} className="queue-col">
              <div className="queue-head">
                <div className="queue-name">{def.label}</div>
                <div className="queue-meta">SLA {def.sla_hours}h · {list.length} case{list.length === 1 ? '' : 's'}</div>
              </div>
              {list.length === 0 ? <div className="queue-empty">Empty</div> :
                list.map((c) => (
                  <Link key={c.id} to={`/cases/${c.id}`} className="queue-card">
                    <div className="queue-card-row">
                      <span className="queue-card-id">{c.id}</span>
                      <RiskBadge risk={c.routing.risk} />
                    </div>
                    <div className="queue-card-name">{c.fields?.customer_name?.value ?? 'Unidentified'}</div>
                    <div className="queue-card-sub">{c.classification.label} · {Math.round(c.classification.confidence * 100)}%</div>
                    <div className="queue-card-row">
                      <StatusBadge status={c.status} />
                      {c.exceptions.length > 0 ? <span className="pill">{c.exceptions.length} exc.</span> : null}
                    </div>
                  </Link>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
