import React, { useEffect } from 'react';
import { useState } from 'react';
import { api } from '../api.js';
import { useSession } from '../session.jsx';

function Stat({ label, value, sub }) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub ? <div className="stat-sub">{sub}</div> : null}
    </div>
  );
}

export default function Reports() {
  const { can } = useSession();
  const [data, setData] = useState(null);
  useEffect(() => { api.reports().then(setData).catch(() => {}); }, []);
  if (!data) return <div className="loading">Loading…</div>;

  const totals = data.totals;
  return (
    <div>
      <div className="page-header">
        <h1>Operational reports</h1>
        <div className="page-sub">Volume, automation rate, and exception breakdown across all cases.</div>
      </div>

      <div className="stats">
        <Stat label="Total cases" value={totals.uploadedCases} />
        <Stat label="Auto-classified" value={totals.autoClassified}
              sub={`${totals.uploadedCases ? Math.round((totals.autoClassified / totals.uploadedCases) * 100) : 0}% of total`} />
        <Stat label="Manual review rate" value={`${Math.round(totals.manualReviewRate * 100)}%`} />
        <Stat label="Operator overrides" value={totals.overrides} />
        <Stat label="Avg classification confidence" value={`${Math.round(totals.avgConfidence * 100)}%`} />
      </div>

      <div className="grid two-col">
        <section className="panel">
          <div className="panel-title">Routing volume by queue</div>
          <Bars data={Object.entries(data.byQueue).map(([id, q]) => ({ id, label: q.label, value: q.count, sub: `SLA ${q.sla_hours ?? '—'}h` }))} />
        </section>
        <section className="panel">
          <div className="panel-title">Cases by type</div>
          <Bars data={Object.entries(data.byCaseType).map(([id, t]) => ({ id, label: t.label, value: t.count }))} />
        </section>
      </div>

      <div className="grid two-col">
        <section className="panel">
          <div className="panel-title">Exceptions by code</div>
          <Bars data={Object.entries(data.exceptionsByCode).map(([id, v]) => ({ id, label: id.replace(/_/g, ' '), value: v }))} />
        </section>
        <section className="panel">
          <div className="panel-title">Risk distribution</div>
          <div className="risk-row">
            <div className="risk-pill risk-red">Red · {data.byRisk.red}</div>
            <div className="risk-pill risk-amber">Amber · {data.byRisk.amber}</div>
            <div className="risk-pill risk-green">Green · {data.byRisk.green}</div>
          </div>
          <div className="panel-title" style={{ marginTop: 16 }}>Status</div>
          <Bars data={Object.entries(data.byStatus).map(([id, v]) => ({ id, label: id, value: v }))} />
        </section>
      </div>

      <div className="panel">
        <div className="panel-title">Exports</div>
        <div className="export-row">
          <a className="btn" href="/api/reports/export.csv">Cases CSV</a>
          {can('export_audit') ? <a className="btn" href="/api/audit/export.json">Full audit JSON</a> :
            <span className="muted">Audit export requires Compliance Reviewer or Admin role.</span>}
        </div>
      </div>
    </div>
  );
}

function Bars({ data }) {
  if (!data || data.length === 0) return <div className="muted">No data.</div>;
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="bars">
      {data.map((d) => (
        <div key={d.id} className="bar-row">
          <div className="bar-label">{d.label}</div>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${(d.value / max) * 100}%` }} /></div>
          <div className="bar-value">{d.value}{d.sub ? <span className="muted"> · {d.sub}</span> : null}</div>
        </div>
      ))}
    </div>
  );
}
