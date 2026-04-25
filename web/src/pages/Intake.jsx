import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useSession } from '../session.jsx';

// Document-type templates the operator can pick when adding a new file.
// In a real deployment the OCR + classifier would infer this; for the
// prototype the operator either picks it explicitly or we infer from filename.
const DOC_TYPES = [
  'claim_form',
  'pension_transfer_form',
  'death_certificate',
  'proof_of_id',
  'proof_of_address',
  'incident_report',
  'correspondence',
  'unknown'
];

function inferDocType(filename) {
  const f = filename.toLowerCase();
  if (f.includes('claim')) return 'claim_form';
  if (f.includes('pension')) return 'pension_transfer_form';
  if (f.includes('death')) return 'death_certificate';
  if (f.includes('passport') || f.includes('id_')) return 'proof_of_id';
  if (f.includes('address')) return 'proof_of_address';
  if (f.includes('incident')) return 'incident_report';
  if (f.includes('letter') || f.includes('email')) return 'correspondence';
  return 'unknown';
}

function readAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = reject;
    // Try text first; for PDFs/images we won't get useful text without OCR,
    // but the user can paste OCR text in the simulator field.
    reader.readAsText(file);
  });
}

export default function Intake() {
  const navigate = useNavigate();
  const { role, actor } = useSession();
  const [files, setFiles] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function addFiles(fileList) {
    const arr = Array.from(fileList);
    const next = [];
    for (const f of arr) {
      let text = '';
      try {
        text = await readAsText(f);
      } catch {
        text = '';
      }
      next.push({
        id: `${f.name}-${f.size}-${Date.now()}`,
        filename: f.name,
        mimeType: f.type || 'application/octet-stream',
        size: f.size,
        documentType: inferDocType(f.name),
        text
      });
    }
    setFiles((curr) => [...curr, ...next]);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
  }

  function update(id, patch) {
    setFiles((curr) => curr.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  }
  function remove(id) {
    setFiles((curr) => curr.filter((f) => f.id !== id));
  }

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createCase({
        documents: files.map(({ id, ...rest }) => rest),
        actor,
        role: role.id,
        source: 'ui_upload'
      });
      navigate(`/cases/${res.case.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmit = files.length > 0 && !submitting;

  return (
    <div className="intake">
      <div className="page-header">
        <h1>Case intake</h1>
        <div className="page-sub">
          Upload one or more incoming documents. The agent will classify each item, extract structured fields,
          run business rules, and propose a routing queue. Nothing is committed to a queue without human approval.
        </div>
      </div>

      <div
        className={`dropzone${dragOver ? ' drag' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        <div className="dropzone-title">Drag & drop scanned PDFs, images, or emails</div>
        <div className="dropzone-hint">
          For the prototype, document text is read from the file or from the OCR-text box below.
          Real deployments would feed this through a local OCR pipeline before classification.
        </div>
        <label className="btn primary">
          Choose files
          <input
            type="file"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => addFiles(e.target.files)}
          />
        </label>
        <DemoLoader onLoad={(docs) => setFiles((curr) => [...curr, ...docs.map((d, i) => ({ ...d, id: `demo-${Date.now()}-${i}` }))])} />
      </div>

      {error ? <div className="banner error">{error}</div> : null}

      {files.length === 0 ? null : (
        <div className="file-list">
          <div className="file-list-header">
            <div>{files.length} item{files.length === 1 ? '' : 's'} ready</div>
            <button className="btn primary" disabled={!canSubmit} onClick={submit}>
              {submitting ? 'Processing…' : 'Submit for triage'}
            </button>
          </div>
          {files.map((f) => (
            <div key={f.id} className="file-card">
              <div className="file-card-row">
                <div className="file-meta">
                  <div className="file-name">{f.filename}</div>
                  <div className="file-sub">{f.mimeType} · {Math.round(f.size / 1024) || 1} KB</div>
                </div>
                <label className="field">
                  <span>Document type</span>
                  <select value={f.documentType} onChange={(e) => update(f.id, { documentType: e.target.value })}>
                    {DOC_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
                  </select>
                </label>
                <button className="btn ghost danger" onClick={() => remove(f.id)}>Remove</button>
              </div>
              <label className="field">
                <span>OCR text (paste or edit — used by the classifier and extractor)</span>
                <textarea
                  rows={4}
                  value={f.text}
                  onChange={(e) => update(f.id, { text: e.target.value })}
                  placeholder="Document text will be populated by OCR in production. Paste sample text here for the demo."
                />
              </label>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DemoLoader({ onLoad }) {
  const [open, setOpen] = useState(false);
  const [templates, setTemplates] = useState([]);
  useEffect(() => {
    if (open && templates.length === 0) {
      // Pull templates from the seed file via a tiny static endpoint.
      fetch('/api/cases?limit=1')
        .then(() => setTemplates(BUILTIN_TEMPLATES))
        .catch(() => setTemplates(BUILTIN_TEMPLATES));
    }
  }, [open, templates.length]);
  if (!open) {
    return <button className="btn ghost" onClick={() => setOpen(true)}>Or load a demo document…</button>;
  }
  return (
    <div className="demo-loader">
      <div className="demo-loader-title">Demo document templates</div>
      <div className="demo-loader-grid">
        {BUILTIN_TEMPLATES.map((tpl) => (
          <button key={tpl.label} className="demo-card" onClick={() => onLoad(tpl.documents)}>
            <div className="demo-card-title">{tpl.label}</div>
            <div className="demo-card-sub">{tpl.documents.length} document{tpl.documents.length === 1 ? '' : 's'}</div>
          </button>
        ))}
      </div>
      <button className="btn ghost" onClick={() => setOpen(false)}>Close</button>
    </div>
  );
}

// Mirror of server seed templates so the operator can quickly add demo docs
// to the intake area without re-seeding. Keep in sync with sampleDocuments.js.
const BUILTIN_TEMPLATES = [
  {
    label: 'Insurance claim (clean)',
    documents: [
      { filename: 'claim_form_demo.pdf', documentType: 'claim_form', mimeType: 'application/pdf',
        text: 'MOTOR INSURANCE CLAIM FORM\nName: Olivia Reed\nPolicy number: POL-660014\nClaim reference: CLM-44210\nDate of birth: 09/05/1988\nAddress: 5 Pine Road, Leeds, LS6 3AA\nDescription of loss: Storm damage to property.' },
      { filename: 'incident_report_demo.pdf', documentType: 'incident_report', mimeType: 'application/pdf',
        text: 'INCIDENT REPORT\nName: Olivia Reed\nPolicy: POL-660014\nClaim: CLM-44210\nSubmitted by claimant.' }
    ]
  },
  {
    label: 'Deceased account transfer (missing ID)',
    documents: [
      { filename: 'cover_letter_demo.pdf', documentType: 'correspondence', mimeType: 'application/pdf',
        text: 'Dear Sirs,\nOn behalf of the executors of the estate of the deceased Mr. Henry Lawson, who died on 04/01/2026,\nplease arrange transfer of policy POL-771203.\nName: Henry Lawson\nDate of birth: 11/09/1944\nDate of death: 04/01/2026\nPolicy number: POL-771203\nSender: Marshall Estates' },
      { filename: 'death_certificate_demo.pdf', documentType: 'death_certificate', mimeType: 'application/pdf',
        text: 'CERTIFIED COPY\nName: Henry Lawson\nDate of death: 04/01/2026\nCause of death: Natural causes' }
    ]
  },
  {
    label: 'Identity check (name mismatch)',
    documents: [
      { filename: 'cover_letter_demo.pdf', documentType: 'correspondence', mimeType: 'application/pdf',
        text: 'Dear Sir/Madam,\nPlease find enclosed identity documents for verification.\nName: Anna Petrov\nPolicy number: POL-552003\nDate of birth: 17/02/1990' },
      { filename: 'passport_demo.png', documentType: 'proof_of_id', mimeType: 'image/png',
        text: 'PASSPORT\nName: Anna Maria Petrova\nDate of birth: 17/02/1990\nPassport number: 884001223' }
    ]
  }
];
