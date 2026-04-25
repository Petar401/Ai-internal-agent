// Lightweight session context that simulates role-based access.
// In a real deployment this would be backed by SSO / SAML / OIDC and the
// backend would enforce roles; here we just render-gate UI affordances.

import React, { createContext, useContext, useMemo, useState } from 'react';

const ROLES = [
  { id: 'operator', label: 'Operator', name: 'Sam Patel' },
  { id: 'team_leader', label: 'Team Leader', name: 'Priya Shah' },
  { id: 'compliance_reviewer', label: 'Compliance Reviewer', name: 'Niamh O’Connor' },
  { id: 'admin', label: 'Admin', name: 'Tom Becker' }
];

const PERMISSIONS = {
  operator: ['view', 'edit_fields', 'override_classification'],
  team_leader: ['view', 'edit_fields', 'override_classification', 'acknowledge', 'approve', 'reject'],
  compliance_reviewer: ['view', 'export_audit'],
  admin: ['view', 'edit_fields', 'override_classification', 'acknowledge', 'approve', 'reject', 'export_audit', 'manage_rules']
};

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [roleId, setRoleId] = useState('operator');
  const value = useMemo(() => {
    const role = ROLES.find((r) => r.id === roleId) ?? ROLES[0];
    const can = (perm) => PERMISSIONS[role.id]?.includes(perm) ?? false;
    return { role, roles: ROLES, setRoleId, can, actor: role.name };
  }, [roleId]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
