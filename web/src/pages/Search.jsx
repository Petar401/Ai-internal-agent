import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import RiskBadge from '../components/RiskBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';

export default function Search() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);

  useEffect(() => {
    if (!q) { setResults(null); return; }
    const t = setTimeout(() => api.search(q).then((d) => setResults(d.results)).catch(() => setResults([])), 200);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div>
      <div className="page-header">
        <h1>Search</h1>
        <div className="page-sub">Find a case by ID, customer name, policy number, claim reference, or pension reference.</div>
      </div>

      <input
        className="search-input"
        placeholder="e.g. POL-204918 or Holloway"
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      {results == null ? null :
        results.length === 0 ? <EmptyState title="No matches" hint="Try a different search term." /> :
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Customer</th>
                <th>Type</th>
                <th>Policy</th>
                <th>Claim</th>
                <th>Risk</th>
                <th>Queue</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id}>
                  <td><Link to={`/cases/${r.id}`} className="link">{r.id}</Link></td>
                  <td>{r.customer ?? <span className="muted">—</span>}</td>
                  <td>{r.caseType}</td>
                  <td>{r.policyNumber ?? <span className="muted">—</span>}</td>
                  <td>{r.claimReference ?? <span className="muted">—</span>}</td>
                  <td><RiskBadge risk={r.risk} /></td>
                  <td>{r.queue}</td>
                  <td>{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      }
    </div>
  );
}
