// Routing module: decides which queue a case goes to.
//
// Logic:
//   - Confidence below auto-route threshold OR any blocking exception => manual_review
//   - Otherwise route to the queue defined for the case type
//
// The decision is returned as a structured object so the UI can show *why*
// the case is going where it is going.

import { getRules } from '../config.js';

export function route({ classification, exceptions = [] }) {
  const rules = getRules();
  const def = rules.caseTypes[classification.caseType];
  const primaryQueue = def?.queue ?? 'manual_review';

  const blocking = exceptions.filter((e) => e.blocking);
  const lowConf = classification.confidence < rules.confidence.autoRouteThreshold;

  let queue = primaryQueue;
  let reasons = [];

  if (blocking.length > 0) {
    queue = 'manual_review';
    reasons.push(`Blocked by ${blocking.length} exception(s): ${blocking.map((e) => e.code).join(', ')}`);
  }
  if (lowConf) {
    if (queue !== 'manual_review') {
      queue = 'manual_review';
    }
    reasons.push(`Confidence ${classification.confidence} below auto-route threshold ${rules.confidence.autoRouteThreshold}`);
  }
  if (reasons.length === 0) {
    reasons.push(`Auto-routed to ${rules.queues[queue]?.label ?? queue} based on case type and clean exception list`);
  }

  const risk = blocking.length > 0
    ? 'red'
    : exceptions.length > 0 || lowConf
      ? 'amber'
      : 'green';

  return {
    queue,
    queueLabel: rules.queues[queue]?.label ?? queue,
    primaryQueue,
    primaryQueueLabel: rules.queues[primaryQueue]?.label ?? primaryQueue,
    reasons,
    risk,
    requiresHumanApproval: queue === 'manual_review' || risk !== 'green'
  };
}
