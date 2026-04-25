import React from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { useSession } from './session.jsx';
import Intake from './pages/Intake.jsx';
import Cases from './pages/Cases.jsx';
import CaseDetail from './pages/CaseDetail.jsx';
import Search from './pages/Search.jsx';
import Reports from './pages/Reports.jsx';
import Audit from './pages/Audit.jsx';
import Queues from './pages/Queues.jsx';

const NAV = [
  { to: '/intake', label: 'Intake' },
  { to: '/cases', label: 'Cases' },
  { to: '/queues', label: 'Queues' },
  { to: '/search', label: 'Search' },
  { to: '/reports', label: 'Reports' },
  { to: '/audit', label: 'Audit' }
];

export default function App() {
  const { role, roles, setRoleId } = useSession();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">IDIA</div>
          <div className="brand-sub">Internal Document Intake Agent</div>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="footer-line">v0.1.0 · local prototype</div>
          <div className="footer-line muted">No documents leave this host.</div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <div className="env-tag">PRIVATE / ON-PREM PROTOTYPE</div>
          </div>
          <div className="topbar-right">
            <label className="role-switcher">
              <span className="role-label">Acting as</span>
              <select value={role.id} onChange={(e) => setRoleId(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} — {r.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>
        <div className="page">
          <Routes>
            <Route path="/" element={<Navigate to="/cases" replace />} />
            <Route path="/intake" element={<Intake />} />
            <Route path="/cases" element={<Cases />} />
            <Route path="/cases/:id" element={<CaseDetail />} />
            <Route path="/queues" element={<Queues />} />
            <Route path="/search" element={<Search />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/audit" element={<Audit />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}
