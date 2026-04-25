import { Router } from 'express';
import { listEvents } from '../modules/auditLogger.js';

const router = Router();

router.get('/', (req, res) => {
  const { caseId, limit } = req.query;
  const events = listEvents({ caseId: caseId || undefined, limit: limit ? Number(limit) : 200 });
  res.json({ events });
});

router.get('/export.json', (req, res) => {
  const events = listEvents({ limit: 100000 });
  res.setHeader('Content-Disposition', 'attachment; filename="audit.json"');
  res.json({ events, exportedAt: new Date().toISOString() });
});

export default router;
