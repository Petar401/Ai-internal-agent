// Seeds the demo store with the realistic submissions in sampleDocuments.js.
// Re-runnable via `npm run seed` (resets the store first).

import { resetStore, loadStore } from '../db.js';
import { processSubmission } from '../modules/ingestion.js';
import { SAMPLE_SUBMISSIONS } from './sampleDocuments.js';

export function seedFresh() {
  resetStore({ cases: [], documents: [], events: [], users: [] });
  for (const sub of SAMPLE_SUBMISSIONS) {
    processSubmission({
      documents: sub.documents,
      actor: 'seed_script',
      role: 'system',
      source: sub.source ?? 'seed'
    });
  }
}

export function seedIfEmpty() {
  const store = loadStore();
  if (store.cases.length === 0) seedFresh();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  seedFresh();
  console.log(`[seed] seeded ${SAMPLE_SUBMISSIONS.length} demo submissions`);
}
