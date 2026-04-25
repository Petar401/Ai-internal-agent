// Ingestion coordinator: takes a raw incoming submission (one or more
// documents), runs each through the pipeline, aggregates results into a
// case-level view, and persists the case + audit events.
//
// This is the top-level "agent" entry point. UI calls go through here.

import { nanoid } from 'nanoid';
import { withStore } from '../db.js';
import { classify } from './classifier.js';
import { extract } from './extractor.js';
import { evaluate as evaluateRules, evaluateNameMismatch } from './rulesEngine.js';
import { route } from './router.js';
import { recordEvent } from './auditLogger.js';

export function processSubmission({ documents, actor = 'system', role = 'system', source = 'ui_upload' }) {
  return withStore((store) => {
    const caseId = `CASE-${new Date().getFullYear()}-${String(store.cases.length + 1).padStart(4, '0')}`;

    // 1. Per-document classification + extraction.
    const processedDocs = documents.map((d) => {
      const cls = classify(d.text, { filename: d.filename, subject: d.subject });
      const ext = extract(d.text, { fields: d.fields }, cls.caseType);
      return {
        id: `doc_${nanoid(10)}`,
        caseId,
        filename: d.filename,
        documentType: d.documentType ?? 'unknown',
        mimeType: d.mimeType ?? 'text/plain',
        size: d.size ?? (d.text ? d.text.length : 0),
        uploadedAt: new Date().toISOString(),
        text: d.text ?? '',
        classification: cls,
        extraction: ext,
        // For optional preview: a short excerpt the UI can render safely.
        excerpt: (d.text || '').slice(0, 600)
      };
    });

    // 2. Aggregate to a case-level classification.
    // Pick the highest-confidence non-general type if available; otherwise
    // fall back to the highest-confidence overall.
    const ranked = [...processedDocs].sort((a, b) => b.classification.confidence - a.classification.confidence);
    const primary = ranked.find((d) => d.classification.caseType !== 'general_correspondence' && d.classification.confidence > 0.4)
      ?? ranked[0];
    const caseClassification = primary
      ? { ...primary.classification, sourceDocumentId: primary.id }
      : { caseType: 'general_correspondence', label: 'General Correspondence', confidence: 0.2, signals: [], scores: {} };

    // 3. Aggregate extracted fields. Highest-confidence wins per field.
    const aggregateFields = {};
    for (const d of processedDocs) {
      for (const [name, info] of Object.entries(d.extraction.fields)) {
        if (!aggregateFields[name] || aggregateFields[name].confidence < info.confidence) {
          aggregateFields[name] = { ...info, sourceDocumentId: d.id };
        }
      }
    }
    const aggExtraction = {
      fields: aggregateFields,
      missing: extract('', { fields: Object.fromEntries(Object.entries(aggregateFields).map(([k, v]) => [k, v.value])) }, caseClassification.caseType).missing
    };

    // 4. Rules: per-case exceptions + cross-document name mismatch.
    const documentTypes = processedDocs.map((d) => d.documentType);
    const exceptions = evaluateRules({
      classification: caseClassification,
      extraction: aggExtraction,
      documentTypes,
      existingCases: store.cases,
      currentCaseId: caseId
    });
    const nameMismatch = evaluateNameMismatch(
      processedDocs.map((d) => ({ documentId: d.id, name: d.extraction.fields.customer_name?.value }))
    );
    if (nameMismatch) exceptions.push(nameMismatch);

    // 5. Routing decision.
    const routing = route({ classification: caseClassification, exceptions });

    const now = new Date().toISOString();
    const newCase = {
      id: caseId,
      createdAt: now,
      updatedAt: now,
      source,
      status: routing.requiresHumanApproval ? 'awaiting_review' : 'pending_approval',
      approvedAt: null,
      approvedBy: null,
      classification: caseClassification,
      classificationOverridden: false,
      fields: aggregateFields,
      missing: aggExtraction.missing,
      exceptions,
      routing,
      documents: processedDocs.map((d) => d.id)
    };

    store.cases.push(newCase);
    for (const d of processedDocs) store.documents.push(d);

    recordEvent(store, {
      caseId,
      actor,
      role,
      type: 'case.created',
      summary: `Case created via ${source} with ${processedDocs.length} document(s)`,
      details: {
        documents: processedDocs.map((d) => ({ id: d.id, filename: d.filename, type: d.documentType }))
      }
    });
    recordEvent(store, {
      caseId,
      actor: 'classifier',
      role: 'system',
      type: 'classification.applied',
      summary: `Classified as ${caseClassification.label} (confidence ${caseClassification.confidence})`,
      details: { caseType: caseClassification.caseType, confidence: caseClassification.confidence, signals: caseClassification.signals }
    });
    recordEvent(store, {
      caseId,
      actor: 'extractor',
      role: 'system',
      type: 'extraction.applied',
      summary: `Extracted ${Object.keys(aggregateFields).length} field(s); missing ${aggExtraction.missing.length}`,
      details: { fields: Object.keys(aggregateFields), missing: aggExtraction.missing }
    });
    if (exceptions.length > 0) {
      recordEvent(store, {
        caseId,
        actor: 'rules_engine',
        role: 'system',
        type: 'exceptions.raised',
        summary: `${exceptions.length} exception(s) raised`,
        details: exceptions
      });
    }
    recordEvent(store, {
      caseId,
      actor: 'router',
      role: 'system',
      type: 'routing.proposed',
      summary: `Proposed queue: ${routing.queueLabel} (risk ${routing.risk})`,
      details: routing
    });

    return newCase;
  });
}
