import { Router } from 'express';
import { loadStore } from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ results: [] });
  const store = loadStore();
  const results = store.cases
    .map((c) => {
      const haystacks = [
        c.id,
        c.classification?.label,
        c.classification?.caseType,
        c.routing?.queueLabel,
        c.fields?.customer_name?.value,
        c.fields?.policy_number?.value,
        c.fields?.claim_reference?.value,
        c.fields?.pension_account_reference?.value,
        c.fields?.address?.value
      ].filter(Boolean);
      const score = haystacks.reduce((acc, h) => acc + (String(h).toLowerCase().includes(q) ? 1 : 0), 0);
      return score > 0
        ? {
            score,
            id: c.id,
            status: c.status,
            queue: c.routing.queueLabel,
            caseType: c.classification.label,
            risk: c.routing.risk,
            customer: c.fields?.customer_name?.value,
            policyNumber: c.fields?.policy_number?.value,
            claimReference: c.fields?.claim_reference?.value,
            createdAt: c.createdAt
          }
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 50);
  res.json({ results });
});

export default router;
