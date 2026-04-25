// Document classifier.
//
// This implementation is rules + keyword scoring on the text we already hold.
// It is deterministic so the demo behaves predictably. The exposed interface:
//
//   classify(text, metadata) -> { caseType, confidence, scores, signals }
//
// Replace the body of `classify` with:
//   - a local LLM call (e.g. llama.cpp / Ollama) on `text`
//   - a fine-tuned classifier (e.g. ONNX runtime) loaded from disk
//   - a remote API only behind a feature flag, never on by default
// keeping the same return shape.

import { getRules } from '../config.js';

const TOKEN_RE = /[a-z][a-z\-']+/g;

function tokenize(text) {
  return (text || '').toLowerCase().match(TOKEN_RE) || [];
}

function scoreCaseType(tokens, keywords) {
  const matches = [];
  for (const kw of keywords) {
    const kwLower = kw.toLowerCase();
    if (kwLower.includes(' ')) {
      // multi-word phrase
      if (tokens.join(' ').includes(kwLower)) matches.push(kw);
    } else if (tokens.includes(kwLower)) {
      matches.push(kw);
    }
  }
  // Score = matched keyword count weighted by keyword list length, normalised.
  const raw = matches.length / Math.max(keywords.length, 1);
  return { score: raw, matches };
}

export function classify(text, metadata = {}) {
  const rules = getRules();
  const tokens = tokenize(`${metadata.filename ?? ''} ${metadata.subject ?? ''} ${text ?? ''}`);

  const scores = {};
  const signalsByType = {};
  for (const [caseType, def] of Object.entries(rules.caseTypes)) {
    const { score, matches } = scoreCaseType(tokens, def.keywords);
    scores[caseType] = score;
    signalsByType[caseType] = matches;
  }

  // Pick highest-scoring case type. Tie-break: more specific case types beat
  // general_correspondence so we don't silently drop sensitive cases there.
  const sorted = Object.entries(scores).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    if (a[0] === 'general_correspondence') return 1;
    if (b[0] === 'general_correspondence') return -1;
    return 0;
  });

  const [topType, topScore] = sorted[0] ?? ['general_correspondence', 0];
  const [, secondScore] = sorted[1] ?? [null, 0];

  // Confidence blends absolute keyword density and the margin over runner-up.
  const margin = topScore - secondScore;
  const density = Math.min(topScore * 2.5, 1);
  let confidence = Math.min(0.45 + density * 0.4 + margin * 1.2, 0.99);
  if (topScore === 0) confidence = 0.2;

  return {
    caseType: topType,
    label: rules.caseTypes[topType]?.label ?? topType,
    confidence: Number(confidence.toFixed(2)),
    scores,
    signals: signalsByType[topType] ?? [],
    allSignals: signalsByType
  };
}
