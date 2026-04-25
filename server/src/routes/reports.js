import { Router } from 'express';
import { loadStore } from '../db.js';
import { getRules } from '../config.js';

const router = Router();

router.get('/', (req, res) => {
  const store = loadStore();
  const rules = getRules();
  const cases = store.cases;
  const total = cases.length;

  const autoClassified = cases.filter((c) => !c.classificationOverridden && c.classification.confidence >= rules.confidence.autoRouteThreshold).length;
  const manualReview = cases.filter((c) => c.routing.queue === 'manual_review').length;
  const overridden = cases.filter((c) => c.classificationOverridden).length;
  const avgConfidence = total === 0
    ? 0
    : Number((cases.reduce((acc, c) => acc + (c.classification.confidence || 0), 0) / total).toFixed(2));

  const exceptionsByCode = {};
  for (const c of cases) {
    for (const e of c.exceptions) {
      exceptionsByCode[e.code] = (exceptionsByCode[e.code] || 0) + 1;
    }
  }

  const byQueue = {};
  for (const [queueId, def] of Object.entries(rules.queues)) {
    byQueue[queueId] = { label: def.label, count: 0, sla_hours: def.sla_hours };
  }
  for (const c of cases) {
    const q = c.routing.queue;
    if (!byQueue[q]) byQueue[q] = { label: q, count: 0, sla_hours: null };
    byQueue[q].count += 1;
  }

  const byCaseType = {};
  for (const [id, def] of Object.entries(rules.caseTypes)) {
    byCaseType[id] = { label: def.label, count: 0 };
  }
  for (const c of cases) {
    const t = c.classification.caseType;
    if (!byCaseType[t]) byCaseType[t] = { label: t, count: 0 };
    byCaseType[t].count += 1;
  }

  const byStatus = {};
  for (const c of cases) byStatus[c.status] = (byStatus[c.status] || 0) + 1;

  const byRisk = { red: 0, amber: 0, green: 0 };
  for (const c of cases) byRisk[c.routing.risk] = (byRisk[c.routing.risk] || 0) + 1;

  res.json({
    totals: {
      uploadedCases: total,
      autoClassified,
      manualReviewRate: total === 0 ? 0 : Number((manualReview / total).toFixed(2)),
      overrides: overridden,
      avgConfidence
    },
    exceptionsByCode,
    byQueue,
    byCaseType,
    byStatus,
    byRisk
  });
});

router.get('/export.csv', (req, res) => {
  const store = loadStore();
  const headers = [
    'case_id',
    'created_at',
    'status',
    'case_type',
    'confidence',
    'risk',
    'queue',
    'customer_name',
    'policy_number',
    'claim_reference',
    'exception_count',
    'documents'
  ];
  const rows = store.cases.map((c) => [
    c.id,
    c.createdAt,
    c.status,
    c.classification.caseType,
    c.classification.confidence,
    c.routing.risk,
    c.routing.queue,
    c.fields?.customer_name?.value ?? '',
    c.fields?.policy_number?.value ?? '',
    c.fields?.claim_reference?.value ?? '',
    c.exceptions.length,
    c.documents.length
  ]);
  const escape = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="cases.csv"');
  res.send(csv);
});

export default router;
