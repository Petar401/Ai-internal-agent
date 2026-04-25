// Append-only audit logger. Every state-changing action in the system writes
// an event here. Replace persistence with a tamper-evident store (e.g. WORM
// bucket, append-only log table) for a real deployment.

import { withStore } from '../db.js';
import { nanoid } from 'nanoid';

export function recordEvent(store, event) {
  const evt = {
    id: `evt_${nanoid(10)}`,
    ts: new Date().toISOString(),
    caseId: event.caseId ?? null,
    actor: event.actor ?? 'system',
    role: event.role ?? 'system',
    type: event.type,
    summary: event.summary ?? '',
    details: event.details ?? null
  };
  store.events.push(evt);
  return evt;
}

export function logEvent(event) {
  return withStore((store) => recordEvent(store, event));
}

export function listEvents({ caseId, limit = 200 } = {}) {
  return withStore((store) => {
    const events = caseId
      ? store.events.filter((e) => e.caseId === caseId)
      : store.events;
    return events.slice(-limit).reverse();
  });
}
