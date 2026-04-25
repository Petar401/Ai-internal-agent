import { Router } from 'express';
import { withStore, loadStore } from '../db.js';
import { processSubmission } from '../modules/ingestion.js';
import { recordEvent } from '../modules/auditLogger.js';
import { route as runRouter } from '../modules/router.js';
import { evaluate as evaluateRules } from '../modules/rulesEngine.js';
import { extract } from '../modules/extractor.js';
import { getRules } from '../config.js';

const router = Router();

router.get('/', (req, res) => {
  const { status, queue, caseType, q } = req.query;
  const store = loadStore();
  let cases = [...store.cases].reverse();
  if (status) cases = cases.filter((c) => c.status === status);
  if (queue) cases = cases.filter((c) => c.routing.queue === queue);
  if (caseType) cases = cases.filter((c) => c.classification.caseType === caseType);
  if (q) {
    const needle = String(q).toLowerCase();
    cases = cases.filter((c) => {
      const haystack = [
        c.id,
        c.classification?.label,
        c.fields?.customer_name?.value,
        c.fields?.policy_number?.value,
        c.fields?.claim_reference?.value,
        c.fields?.pension_account_reference?.value
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }
  res.json({ cases });
});

router.get('/:id', (req, res) => {
  const store = loadStore();
  const c = store.cases.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'not_found' });
  const documents = store.documents.filter((d) => d.caseId === c.id);
  const events = store.events.filter((e) => e.caseId === c.id);
  res.json({ case: c, documents, events });
});

router.post('/', (req, res) => {
  const { documents, actor, role, source } = req.body || {};
  if (!Array.isArray(documents) || documents.length === 0) {
    return res.status(400).json({ error: 'documents array required' });
  }
  const created = processSubmission({ documents, actor, role, source: source ?? 'ui_upload' });
  res.status(201).json({ case: created });
});

// Manual override of the AI classification.
router.patch('/:id/classification', (req, res) => {
  const { caseType, actor = 'unknown', role = 'operator', reason } = req.body || {};
  const rules = getRules();
  if (!rules.caseTypes[caseType]) {
    return res.status(400).json({ error: 'invalid case type' });
  }
  const result = withStore((store) => {
    const c = store.cases.find((x) => x.id === req.params.id);
    if (!c) return null;
    const previous = c.classification;
    c.classification = {
      ...previous,
      caseType,
      label: rules.caseTypes[caseType].label,
      confidence: 1,
      overriddenFrom: previous.caseType
    };
    c.classificationOverridden = true;
    // Recompute missing fields and exceptions for the new type.
    const fieldValues = Object.fromEntries(Object.entries(c.fields).map(([k, v]) => [k, v.value]));
    const ext = extract('', { fields: fieldValues }, caseType);
    c.missing = ext.missing;
    const documents = store.documents.filter((d) => d.caseId === c.id);
    c.exceptions = evaluateRules({
      classification: c.classification,
      extraction: { fields: c.fields, missing: c.missing },
      documentTypes: documents.map((d) => d.documentType),
      existingCases: store.cases.filter((x) => x.id !== c.id),
      currentCaseId: c.id
    });
    c.routing = runRouter({ classification: c.classification, exceptions: c.exceptions });
    c.status = c.routing.requiresHumanApproval ? 'awaiting_review' : 'pending_approval';
    c.updatedAt = new Date().toISOString();
    recordEvent(store, {
      caseId: c.id,
      actor,
      role,
      type: 'classification.overridden',
      summary: `Classification overridden from ${previous.label} to ${c.classification.label}`,
      details: { previous: previous.caseType, next: caseType, reason }
    });
    return c;
  });
  if (!result) return res.status(404).json({ error: 'not_found' });
  res.json({ case: result });
});

// Edit individual extracted field values.
router.patch('/:id/fields', (req, res) => {
  const { updates, actor = 'unknown', role = 'operator' } = req.body || {};
  if (!updates || typeof updates !== 'object') return res.status(400).json({ error: 'updates required' });
  const result = withStore((store) => {
    const c = store.cases.find((x) => x.id === req.params.id);
    if (!c) return null;
    const previous = {};
    for (const [k, v] of Object.entries(updates)) {
      previous[k] = c.fields[k]?.value ?? null;
      if (v == null || v === '') {
        delete c.fields[k];
      } else {
        c.fields[k] = { value: String(v), confidence: 1, source: 'manual_edit', sourceDocumentId: null };
      }
    }
    const fieldValues = Object.fromEntries(Object.entries(c.fields).map(([k, v]) => [k, v.value]));
    const ext = extract('', { fields: fieldValues }, c.classification.caseType);
    c.missing = ext.missing;
    const documents = store.documents.filter((d) => d.caseId === c.id);
    c.exceptions = evaluateRules({
      classification: c.classification,
      extraction: { fields: c.fields, missing: c.missing },
      documentTypes: documents.map((d) => d.documentType),
      existingCases: store.cases.filter((x) => x.id !== c.id),
      currentCaseId: c.id
    });
    c.routing = runRouter({ classification: c.classification, exceptions: c.exceptions });
    c.updatedAt = new Date().toISOString();
    recordEvent(store, {
      caseId: c.id,
      actor,
      role,
      type: 'fields.edited',
      summary: `${Object.keys(updates).length} field(s) edited`,
      details: { updates, previous }
    });
    return c;
  });
  if (!result) return res.status(404).json({ error: 'not_found' });
  res.json({ case: result });
});

// Mark exceptions as acknowledged by a reviewer (human checkpoint).
router.post('/:id/acknowledge-exceptions', (req, res) => {
  const { actor = 'unknown', role = 'team_leader', note } = req.body || {};
  const result = withStore((store) => {
    const c = store.cases.find((x) => x.id === req.params.id);
    if (!c) return null;
    c.exceptions = c.exceptions.map((e) => ({ ...e, acknowledged: true, acknowledgedBy: actor, acknowledgedAt: new Date().toISOString() }));
    c.updatedAt = new Date().toISOString();
    recordEvent(store, {
      caseId: c.id,
      actor,
      role,
      type: 'exceptions.acknowledged',
      summary: `Exceptions acknowledged by ${actor}`,
      details: { note, count: c.exceptions.length }
    });
    return c;
  });
  if (!result) return res.status(404).json({ error: 'not_found' });
  res.json({ case: result });
});

// Final human approval -> case is "submitted" to its target queue.
router.post('/:id/approve', (req, res) => {
  const { actor = 'unknown', role = 'team_leader', queueOverride } = req.body || {};
  const rules = getRules();
  const result = withStore((store) => {
    const c = store.cases.find((x) => x.id === req.params.id);
    if (!c) return null;
    if (queueOverride && rules.queues[queueOverride]) {
      c.routing = {
        ...c.routing,
        queue: queueOverride,
        queueLabel: rules.queues[queueOverride].label,
        reasons: [...c.routing.reasons, `Manually re-routed to ${rules.queues[queueOverride].label} by ${actor}`]
      };
    }
    c.status = 'routed';
    c.approvedAt = new Date().toISOString();
    c.approvedBy = actor;
    c.updatedAt = c.approvedAt;
    recordEvent(store, {
      caseId: c.id,
      actor,
      role,
      type: 'case.approved',
      summary: `Approved and routed to ${c.routing.queueLabel} by ${actor}`,
      details: { queue: c.routing.queue }
    });
    return c;
  });
  if (!result) return res.status(404).json({ error: 'not_found' });
  res.json({ case: result });
});

router.post('/:id/reject', (req, res) => {
  const { actor = 'unknown', role = 'team_leader', reason } = req.body || {};
  const result = withStore((store) => {
    const c = store.cases.find((x) => x.id === req.params.id);
    if (!c) return null;
    c.status = 'rejected';
    c.updatedAt = new Date().toISOString();
    recordEvent(store, {
      caseId: c.id,
      actor,
      role,
      type: 'case.rejected',
      summary: `Rejected by ${actor}`,
      details: { reason }
    });
    return c;
  });
  if (!result) return res.status(404).json({ error: 'not_found' });
  res.json({ case: result });
});

// Export a case summary as JSON (CSV produced via the reporting endpoint).
router.get('/:id/export.json', (req, res) => {
  const store = loadStore();
  const c = store.cases.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'not_found' });
  const documents = store.documents.filter((d) => d.caseId === c.id).map((d) => ({
    id: d.id,
    filename: d.filename,
    documentType: d.documentType,
    classification: d.classification,
    fields: d.extraction.fields
  }));
  const events = store.events.filter((e) => e.caseId === c.id);
  res.setHeader('Content-Disposition', `attachment; filename="${c.id}.json"`);
  res.json({ case: c, documents, events, exportedAt: new Date().toISOString() });
});

export default router;
