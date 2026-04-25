import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import RiskBadge, { StatusBadge, ConfidenceMeter } from '../components/RiskBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';

const STATUSES = ['', 'awaiting_review', 'pending_approval', 'routed', 'rejected'];

export default function Cases() {
  const [cases, setCases] = useState(null);
  const [filters, setFilters] = useState({ status: '', queue: '', caseType: '' });
  const [rules, setRules] = useState(null);

  useEffect(() => {
    api.rules().then(setRules).catch(() => {});
  }, []);

  useEffect(() => {
    const params = {};
    for (const [k, v] of Object.entries(filters)) if (v) params[k] = v;
    api.listCases(params).then((d) => setCases(d.cases)).catch(() => setCases([]));
  }, [filters]);

  return (
    <div>
      <div className="page-header">
        <h1>Cases</h1>
        <div className="page-sub">All inbound cases processed by the agent. Filter, then drill into a case to review the AI’s decision and approve routing.</div>
      </div>

      <div className="filters">
        <label>Status
          <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            {STATUSES.map((s) => <option key={s} value={s}>{s || 'All'}</option>)}
          </select>
        </label>
        <label>Queue
          <select value={filters.queue} onChange={(e) => setFilters({ ...filters, queue: e.target.value })}>
            <option value="">All</option>
            {rules && Object.entries(rules.queues).map(([id, def]) => <option key={id} value={id}>{def.label}</option>)}
          </select>
        </label>
        <label>Case type
          <select value={filters.caseType} onChange={(e) => setFilters({ ...filters, caseType: e.target.value })}>
            <option value="">All</option>
            {rules && Object.entries(rules.caseTypes).map(([id, def]) => <option key={id} value={id}>{def.label}</option>)}
          </select>
        </label>
      </div>

      {cases == null ? <div className="loading">Loading…</div> :
        cases.length === 0 ? <EmptyState title="No cases match" hint="Adjust filters or upload new documents from Intake." /> :
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Customer</th>
                <th>Type</th>
                <th>Confidence</th>
                <th>Risk</th>
                <th>Queue</th>
                <th>Status</th>
                <th>Exceptions</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr key={c.id}>
                  <td><Link to={`/cases/${c.id}`} className="link">{c.id}</Link></td>
                  <td>{c.fields?.customer_name?.value ?? <span className="muted">—</span>}</td>
                  <td>
                    {c.classification.label}
                    {c.classificationOverridden ? <span className="pill">overridden</span> : null}
                  </td>
                  <td style={{ width: 130 }}><ConfidenceMeter value={c.classification.confidence} /></td>
                  <td><RiskBadge risk={c.routing.risk} /></td>
                  <td>{c.routing.queueLabel}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td>{c.exceptions.length}</td>
                  <td className="muted">{new Date(c.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      }
    </div>
  );
}
