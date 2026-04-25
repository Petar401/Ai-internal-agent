import { Router } from 'express';
import { getRules } from '../config.js';

const router = Router();

router.get('/rules', (req, res) => {
  res.json(getRules());
});

router.get('/roles', (req, res) => {
  res.json({
    roles: [
      { id: 'operator', label: 'Operator', description: 'Uploads documents, edits extracted fields, initiates cases.' },
      { id: 'team_leader', label: 'Team Leader', description: 'Acknowledges exceptions and approves final routing.' },
      { id: 'compliance_reviewer', label: 'Compliance Reviewer', description: 'Read-only access to audit trail and exports.' },
      { id: 'admin', label: 'Admin', description: 'Manages rules, retention labels, and user roles.' }
    ]
  });
});

export default router;
