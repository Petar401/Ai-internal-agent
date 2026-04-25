# Internal Document Intake Agent (IDIA)

Local-first prototype of an internal AI operations agent for high-volume,
regulated document-processing workflows (insurance / pensions). The agent
performs first-line triage on incoming correspondence — classification,
field extraction, exception detection, and routing — while keeping a human
in control for low-confidence and high-risk cases.

This is **not** a public chatbot. It is designed to look and feel like an
internal enterprise operations tool, with auditability, role separation, and
a privacy-first architecture suited for on-prem or private-VPC deployment.

---

## What it does

For each inbound submission (one or more scanned PDFs, images, or emails)
the agent runs the following pipeline:

```
Ingestion → Classifier → Extractor → Rules engine → Router → Audit logger
```

The result is a **case** with:

- A predicted case type and confidence score, with the matched signals shown to the operator
- Structured fields (customer name, DOB, policy number, claim ref, etc.) with per-field confidence
- An exceptions list (missing required documents, missing required fields, low confidence, name mismatch, duplicate submission, …) with severity and blocking flags
- A proposed routing queue with an explanation of *why* it was chosen
- A red / amber / green risk indicator
- A full append-only audit trail of every system and human action

A reviewer can then edit fields, override the classification, acknowledge
blocking exceptions, and finally approve the case — at which point it is
"submitted" to the target queue. Nothing is committed without that explicit
human checkpoint when the case is anything other than green.

---

## Quick start

Requirements: Node.js 18+ and npm. Nothing else — no native dependencies,
no external APIs.

```bash
# 1. Install workspaces (root, server, web)
npm run install:all

# 2. Optionally seed the demo store with six realistic cases
#    (auto-seeds on first server start if data is empty)
npm run seed

# 3. Start backend (port 4000) and frontend (port 5173) together
npm run dev
```

Then open <http://localhost:5173>.

For a production-style single-process run:

```bash
npm run build   # builds the React app to web/dist
npm start       # server serves the API and the built frontend on :4000
```

---

## Demo data

`npm run seed` (or the first start of the server) populates the store with
six cases that demonstrate the main behaviours:

| # | Case                                                          | What it demonstrates                                          |
|---|---------------------------------------------------------------|---------------------------------------------------------------|
| 1 | Insurance claim — Jane Holloway                               | Clean auto-route (green) to the Claims Team                  |
| 2 | Deceased customer transfer — Albert Morris                    | Missing required document (proof of ID) → blocking exception |
| 3 | Pension transfer — Sandra Kennedy                             | Missing required field (date of birth) → amber               |
| 4 | General correspondence — Marcus Yates                         | Low classifier confidence → routed to manual review          |
| 5 | Duplicate insurance claim — Jane Holloway (resubmission)      | Duplicate submission detection → blocking exception          |
| 6 | Identity verification — Wei Chen / David Wei Chen             | Cross-document name mismatch → blocking exception            |

You can also create new cases interactively from the **Intake** screen,
either by dropping in your own files (their text is read in the browser)
or by selecting one of the built-in demo templates.

---

## Architecture

```
ai-internal-agent/
├─ config/
│  └─ rules.json            # Thresholds, case-type definitions, queues, exception severities
├─ server/
│  ├─ src/
│  │  ├─ index.js           # Express API + (optional) static frontend
│  │  ├─ db.js              # JSON-file datastore (swap for SQLite/Postgres)
│  │  ├─ config.js          # Loads + caches rules.json
│  │  ├─ modules/
│  │  │  ├─ ingestion.js    # Pipeline coordinator: this is the "agent"
│  │  │  ├─ classifier.js   # Document classification (rules-based stub)
│  │  │  ├─ extractor.js    # Field extraction (regex-based stub)
│  │  │  ├─ rulesEngine.js  # Exception detection
│  │  │  ├─ router.js       # Queue routing decision
│  │  │  └─ auditLogger.js  # Append-only event log
│  │  ├─ routes/            # cases, search, reports, audit, meta
│  │  └─ seed/              # Demo submissions + seed runner
└─ web/                     # React + Vite SPA
   └─ src/
      ├─ pages/             # Intake, Cases, CaseDetail, Search, Reports, Audit, Queues
      ├─ components/        # RiskBadge, ConfidenceMeter, EmptyState
      ├─ session.jsx        # Role switcher + permission gating
      └─ api.js             # Thin wrapper around /api/*
```

### Flow of a single submission

```
UI Intake page
   │ POST /api/cases  { documents: [{ filename, documentType, text, ... }] }
   ▼
ingestion.processSubmission(...)
   ├─ classifier.classify(text, metadata)   per document
   ├─ extractor.extract(text, ..., type)    per document
   ├─ aggregate to case-level classification + fields
   ├─ rulesEngine.evaluate(...)             cross-document exceptions
   ├─ router.route(...)                     queue decision + risk
   └─ auditLogger.recordEvent(...)          one event per stage
```

Every state change in a case (operator override, field edit, exception
acknowledgement, approval, rejection) writes a new event to the audit log
through the same `auditLogger` module.

---

## Where to swap in real components later

The prototype is structured so each AI component is behind a function with
a stable contract. To plug in real behaviour, replace the body of the
function and keep the return shape:

| Concern                | Stub location                         | Replace with                                                     |
|------------------------|----------------------------------------|------------------------------------------------------------------|
| OCR (text extraction)  | Frontend `readAsText` + intake form    | A local OCR microservice (Tesseract / PaddleOCR / Donut)         |
| Document classification| `server/src/modules/classifier.js`     | Local LLM (Ollama, llama.cpp), ONNX classifier, or Bedrock-private |
| Field extraction       | `server/src/modules/extractor.js`      | Local key-value model (LayoutLMv3, Donut) or LLM with JSON schema |
| Business rules         | `config/rules.json` + `rulesEngine.js` | Existing rules engine (DROOLS, OPA), or company SOP              |
| Routing                | `server/src/modules/router.js`         | Workflow engine (Camunda, Temporal) target queues                |
| Audit log              | `server/src/modules/auditLogger.js`    | Append-only / WORM store (S3 Object Lock, audit DB)              |
| Datastore              | `server/src/db.js` (JSON file)         | SQLite for single-host on-prem; Postgres for shared deployment   |
| AuthN / RBAC           | `web/src/session.jsx` (role switcher)  | SSO (SAML/OIDC) + server-side permission checks                  |

### Swapping the classifier (example)

```js
// server/src/modules/classifier.js
export async function classify(text, metadata = {}) {
  // 1. Call your local model
  const resp = await fetch('http://localhost:11434/api/generate', {
    method: 'POST',
    body: JSON.stringify({ model: 'llama3', prompt: buildPrompt(text), format: 'json' })
  });
  const json = await resp.json();
  // 2. Return the same shape so nothing else changes
  return {
    caseType: json.case_type,
    label: getRules().caseTypes[json.case_type]?.label ?? json.case_type,
    confidence: json.confidence,
    signals: json.signals ?? [],
    scores: json.scores ?? {}
  };
}
```

### Editing rules without touching code

`config/rules.json` is hot-reloaded (the server re-reads on file change).
You can add a new case type, change the auto-route threshold, mark a new
exception code as blocking, or rename queues — all without rebuilding.

---

## Roles and access (prototype)

A role switcher in the top bar simulates four enterprise roles. The UI
gates affordances based on these permissions:

| Role                | View | Edit fields | Override | Acknowledge | Approve | Export audit |
|---------------------|:----:|:-----------:|:--------:|:-----------:|:-------:|:------------:|
| Operator            | ✓    | ✓           | ✓        |             |         |              |
| Team Leader         | ✓    | ✓           | ✓        | ✓           | ✓       |              |
| Compliance Reviewer | ✓    |             |          |             |         | ✓            |
| Admin               | ✓    | ✓           | ✓        | ✓           | ✓       | ✓            |

In a real deployment the **server** would also enforce these — the prototype
deliberately keeps the surface visible so reviewers can trace every action.

---

## Privacy posture

- **No external API calls by default.** The prototype runs end-to-end
  on a single host with no outbound traffic.
- Document text is held in a local JSON store (`server/data/idia.json`).
  Replace with SQLite/Postgres on disk (encrypted at rest) for deployment.
- The classifier and extractor are deterministic stubs — no model weights
  are downloaded.
- Where AI is later introduced, the abstraction layer makes it possible
  to point at a **local** model (Ollama, llama.cpp, ONNX) before any
  third-party API is considered.
- The audit log is append-only at the application level. For a real
  rollout, persist it to a tamper-evident store (S3 Object Lock, Glacier,
  or an immutable DB table).

---

## Assumptions and limitations

- **OCR is simulated.** The prototype uses the text the file already
  contains (or text the operator pastes). Real PDFs/images would need an
  OCR pipeline ahead of the classifier.
- **The classifier is a keyword scorer.** It is good enough for the seed
  cases and clearly demonstrates the workflow, but it is *not* a real
  model. The signals shown in the UI are the keywords matched.
- **Datastore is a single JSON file.** Concurrency is fine for one user;
  swap to SQLite for a shared prototype deployment.
- **Authentication is mocked.** Roles are picked from a dropdown. The
  server does not currently enforce them — wire to SSO before any real
  data goes near the system.
- **Retention / redaction are placeholders.** `rules.json` exposes
  retention labels per case type; the UI does not yet redact or expire
  data. These hooks are intentionally exposed as the next iteration.

---

## Workflow summary (one paragraph)

A scanned document arrives; the operator drags it into **Intake**. The
agent classifies it, extracts the fields it can, runs the rules engine to
flag missing documents, missing required fields, low-confidence calls,
duplicates, and name mismatches, and proposes a target queue with an
explicit reason and risk colour. The case appears in **Cases** and on the
**Queue dashboard**. A team leader opens the case, sees the AI's
decision side-by-side with the original document text and per-document
extracted fields, fixes anything that needs fixing, acknowledges any
blocking exceptions, and finally **approves** the case — which writes a
final routing event to the audit log and marks the case as routed.
**Reports** rolls everything up for supervisors; **Audit** exposes the
raw event stream for compliance review and export.
