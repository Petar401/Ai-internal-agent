import React from 'react';

export default function RiskBadge({ risk }) {
  const label = { red: 'Red', amber: 'Amber', green: 'Green' }[risk] ?? risk;
  return <span className={`risk-badge risk-${risk}`}>{label}</span>;
}

export function StatusBadge({ status }) {
  const map = {
    awaiting_review: 'Awaiting review',
    pending_approval: 'Pending approval',
    routed: 'Routed',
    rejected: 'Rejected'
  };
  return <span className={`status-badge status-${status}`}>{map[status] ?? status}</span>;
}

export function ConfidenceMeter({ value }) {
  const pct = Math.round((value ?? 0) * 100);
  let tier = 'low';
  if (pct >= 78) tier = 'high';
  else if (pct >= 55) tier = 'mid';
  return (
    <div className={`confidence-meter tier-${tier}`} title={`${pct}% confidence`}>
      <div className="confidence-fill" style={{ width: `${pct}%` }} />
      <div className="confidence-label">{pct}%</div>
    </div>
  );
}
