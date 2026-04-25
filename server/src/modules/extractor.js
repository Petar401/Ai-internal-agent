// Field extractor.
//
// Regex-based extraction over OCR text. Returns:
//   { fields: { name: { value, confidence, source } }, missing: [...] }
//
// Real-world swap-in: replace `extract` with an OCR + key-value model
// (e.g. LayoutLMv3, Donut, or a local LLM with structured output). Keep the
// same return shape so the rules engine, UI, and audit log don't change.

import { getRules } from '../config.js';

const PATTERNS = {
  customer_name: [
    /(?:name|insured|policy\s*holder|claimant|deceased)\s*[:\-]\s*([A-Z][a-z]+(?:[-' ][A-Z][a-z]+){0,3})/i,
    /\bMr\.?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/,
    /\bMrs\.?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/,
    /\bMs\.?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/
  ],
  date_of_birth: [
    /(?:date\s*of\s*birth|d\.?o\.?b\.?|born)\s*[:\-]?\s*(\d{1,2}[\/\-\s][A-Za-z0-9]{1,9}[\/\-\s]\d{2,4})/i
  ],
  date_of_death: [
    /(?:date\s*of\s*death|d\.?o\.?d\.?|died|deceased\s+on)\s*[:\-]?\s*(\d{1,2}[\/\-\s][A-Za-z0-9]{1,9}[\/\-\s]\d{2,4})/i
  ],
  policy_number: [
    /(?:policy\s*(?:number|no\.?|#)|policy)\s*[:\-]?\s*([A-Z]{2,4}[-\/]?\d{5,10})/i,
    /\bPOL[-\/]?\d{5,10}\b/
  ],
  claim_reference: [
    /(?:claim\s*(?:reference|ref(?:erence)?|number|no\.?))\s*[:\-]?\s*([A-Z]{2,4}[-\/]?\d{4,10})/i,
    /\bCLM[-\/]?\d{4,10}\b/
  ],
  pension_account_reference: [
    /(?:pension\s*(?:account|reference|ref)|scheme\s*number)\s*[:\-]?\s*([A-Z]{2,4}[-\/]?\d{4,10})/i,
    /\bPEN[-\/]?\d{4,10}\b/
  ],
  address: [
    /(?:address|residing\s*at)\s*[:\-]\s*([0-9]+[^\n]{5,80})/i
  ],
  sender: [
    /(?:from|sender|sent\s*by)\s*[:\-]\s*([A-Z][^\n]{2,60})/i
  ],
  document_type: [
    /(?:document\s*type|form\s*type)\s*[:\-]\s*([A-Za-z][^\n]{2,40})/i
  ]
};

function searchAll(text, patterns) {
  for (const p of patterns) {
    const m = text.match(p);
    if (m && m[1]) {
      return { value: m[1].trim(), confidence: 0.85, source: p.source };
    }
  }
  return null;
}

export function extract(text, metadata = {}, caseType = null) {
  const rules = getRules();
  const fields = {};

  for (const [name, patterns] of Object.entries(PATTERNS)) {
    const hit = searchAll(text || '', patterns);
    if (hit) fields[name] = hit;
  }

  // Layer in any preset metadata fields (e.g. supplied by a structured intake form).
  if (metadata.fields) {
    for (const [k, v] of Object.entries(metadata.fields)) {
      if (v == null || v === '') continue;
      fields[k] = fields[k] ?? { value: String(v), confidence: 0.95, source: 'metadata' };
    }
  }

  const def = caseType && rules.caseTypes[caseType];
  const required = def ? def.requiredFields : [];
  const missing = required.filter((f) => !fields[f]?.value);

  return { fields, missing };
}
