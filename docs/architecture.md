# IDIA — architecture notes

## Pipeline contract

Each module exposes a single function with a stable shape. This is what
makes them swappable without touching the rest of the system.

### Classifier

```ts
classify(text: string, metadata: { filename?: string; subject?: string })
  -> {
    caseType: string;          // key from rules.caseTypes
    label: string;             // human label
    confidence: number;        // 0..1
    signals: string[];         // tokens / phrases that supported the call
    scores: Record<string, number>; // score per case type for UI debugging
  }
```

### Extractor

```ts
extract(text: string, metadata: { fields?: Record<string, string> }, caseType?: string)
  -> {
    fields: Record<string, { value: string; confidence: number; source: string }>;
    missing: string[];         // required fields per case type that aren't present
  }
```

### Rules engine

```ts
evaluate({ classification, extraction, documentTypes, existingCases, currentCaseId })
  -> Exception[]

evaluateNameMismatch(perDocumentNames: { documentId, name }[]) -> Exception | null

interface Exception {
  code: string;          // e.g. "missing_required_document"
  severity: 'high' | 'medium' | 'low';
  blocking: boolean;     // if true, must be ack'd before approval
  message: string;
  // Plus optional code-specific fields (field, relatedCaseId, groups, …)
}
```

### Router

```ts
route({ classification, exceptions })
  -> {
    queue: string;
    queueLabel: string;
    primaryQueue: string;       // queue the case type would normally go to
    primaryQueueLabel: string;
    reasons: string[];          // explanations shown in UI
    risk: 'red' | 'amber' | 'green';
    requiresHumanApproval: boolean;
  }
```

### Audit logger

```ts
recordEvent(store, {
  caseId, actor, role, type, summary, details
}) -> Event   // also assigns id + ISO timestamp
```

## Threat model considerations

- **Untrusted input**: every document text is treated as untrusted user
  data. The frontend reads as text only; the backend never `eval`s,
  spawns a shell with, or templates document content into a query.
- **PII**: extracted fields are stored alongside the original text. The
  retention policy in `rules.json` is the place to encode "delete after
  N days" rules in a real deployment.
- **Action attribution**: every state-changing endpoint accepts an
  `actor` and `role` and writes them to the audit log. In production
  these should come from the authenticated session, not the request body.

## Future work

- Persist documents to disk separately from the JSON store; reference by content hash.
- Replace JSON store with SQLite + WAL mode (still single-binary on-prem deploy).
- Wire SSO; enforce roles server-side, not just in the UI.
- Add a redaction step that masks PII when exporting audit JSON for non-compliance roles.
- Hot-reload the rules engine on `rules.json` change (basic mtime check is already in place).
