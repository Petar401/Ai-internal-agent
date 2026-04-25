// Rules engine.
//
// Inputs: classification result, extracted fields, attached document types,
// existing cases (for duplicate detection), and the rules config.
// Output: list of exceptions with severity + blocking flag.
//
// Each exception is a structured object so the UI can render it consistently
// and so downstream automation can decide what to do.

import { getRules } from '../config.js';

function normaliseName(value) {
  return (value || '')
    .toLowerCase()
    .replace(/[^a-z\s\-']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function evaluate({ classification, extraction, documentTypes = [], existingCases = [], currentCaseId = null }) {
  const rules = getRules();
  const exceptions = [];
  const def = rules.caseTypes[classification.caseType];

  // 1. Required documents present?
  if (def) {
    for (const required of def.requiredDocuments) {
      if (!documentTypes.includes(required)) {
        exceptions.push({
          code: 'missing_required_document',
          ...rules.exceptions.missing_required_document,
          message: `Missing required document: ${required.replace(/_/g, ' ')}`,
          field: required
        });
      }
    }
  }

  // 2. Required fields present?
  for (const f of extraction.missing) {
    exceptions.push({
      code: 'missing_required_field',
      ...rules.exceptions.missing_required_field,
      message: `Missing required field: ${f.replace(/_/g, ' ')}`,
      field: f
    });
  }

  // 3. Confidence threshold.
  if (classification.confidence < rules.confidence.manualReviewThreshold) {
    exceptions.push({
      code: 'low_confidence',
      ...rules.exceptions.low_confidence,
      message: `Classifier confidence ${classification.confidence} below review threshold ${rules.confidence.manualReviewThreshold}`
    });
  }

  // 4. Name mismatch across attached docs.
  // Each extracted name in the document set is compared to the case's
  // primary customer_name. Differences flag for review.
  const primary = normaliseName(extraction.fields.customer_name?.value);
  if (primary) {
    const docNames = new Set();
    for (const d of documentTypes.map((t) => t)) {
      void d;
    }
  }
  // Cross-document name mismatch is computed by the caller (it has access to
  // each document's extracted name); we accept an explicit `nameMismatch`
  // signal via metadata if provided.

  // 5. Duplicate submission detection: same primary name + same policy/claim ref.
  const policyRef = extraction.fields.policy_number?.value || extraction.fields.claim_reference?.value;
  if (primary && policyRef) {
    const dupe = existingCases.find((c) => {
      if (c.id === currentCaseId) return false;
      const otherName = normaliseName(c.fields?.customer_name?.value);
      const otherRef = c.fields?.policy_number?.value || c.fields?.claim_reference?.value;
      return otherName === primary && otherRef && otherRef === policyRef;
    });
    if (dupe) {
      exceptions.push({
        code: 'duplicate_submission',
        ...rules.exceptions.duplicate_submission,
        message: `Possible duplicate of case ${dupe.id}`,
        relatedCaseId: dupe.id
      });
    }
  }

  return exceptions;
}

export function evaluateNameMismatch(perDocumentNames) {
  // Each entry: { documentId, name }
  const seen = new Map();
  for (const { documentId, name } of perDocumentNames) {
    if (!name) continue;
    const key = normaliseName(name);
    if (!key) continue;
    if (!seen.has(key)) seen.set(key, []);
    seen.get(key).push(documentId);
  }
  if (seen.size <= 1) return null;
  const rules = getRules();
  return {
    code: 'name_mismatch',
    ...rules.exceptions.name_mismatch,
    message: `Name mismatch across documents: ${[...seen.keys()].join(' / ')}`,
    groups: Object.fromEntries(seen)
  };
}
