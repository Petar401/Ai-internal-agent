import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import RiskBadge, { StatusBadge, ConfidenceMeter } from '../components/RiskBadge.jsx';
import { useSession } from '../session.jsx';

const FIELD_ORDER = [
  'customer_name',
  'address',
  'date_of_birth',
  'date_of_death',
  'policy_number',
  'claim_reference',
  'pension_account_reference',
  'document_type',
  'sender'
];

function fieldLabel(name) {
  return name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function CaseDetail() {
  const { id } = useParams();
  const { role, actor, can } = useSession();
  const [data, setData] = useState(null);
  const [rules, setRules] = useState(null);
  const [edits, setEdits] = useState({});
  const [classOverride, setClassOverride] = useState('');
  const [error, setError] = useState(null);
  const [activeDoc, setActiveDoc] = useState(null);

  const refresh = useCallback(() => {
    api.getCase(id).then((d) => {
      setData(d);
      setActiveDoc((curr) => curr ?? d.documents[0]?.id);
    }).catch((err) => setError(err.message));
  }, [id]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { api.rules().then(setRules).catch(() => {}); }, []);

  if (error) return <div className="banner error">{error}</div>;
  if (!data) return <div className="loading">Loading…</div>;

  const c = data.case;
  const doc = data.documents.find((d) => d.id === activeDoc) ?? data.documents[0];

  const allFields = Array.from(new Set([...FIELD_ORDER, ...Object.keys(c.fields)]));
  const blocking = c.exceptions.filter((e) => e.blocking && !e.acknowledged);
  const canApprove = c.status !== 'routed' && c.status !== 'rejected' && blocking.length === 0 && can('approve');

  async function saveFields() {
    if (Object.keys(edits).length === 0) return;
    try {
      await api.setFields(c.id, { updates: edits, actor, role: role.id });
      setEdits({});
      refresh();
    } catch (err) { setError(err.message); }
  }

  async function applyOverride() {
    if (!classOverride) return;
    try {
      await api.setClassification(c.id, { caseType: classOverride, actor, role: role.id, reason: 'operator override from case detail' });
      setClassOverride('');
      refresh();
    } catch (err) { setError(err.message); }
  }

  async function acknowledge() {
    try {
      await api.acknowledge(c.id, { actor, role: role.id });
      refresh();
    } catch (err) { setError(err.message); }
  }

  async function approve() {
    try {
      await api.approve(c.id, { actor, role: role.id });
      refresh();
    } catch (err) { setError(err.message); }
  }

  async function reject() {
    const reason = prompt('Reason for rejection?');
    if (reason == null) return;
    try {
      await api.reject(c.id, { actor, role: role.id, reason });
      refresh();
    } catch (err) { setError(err.message); }
  }

  return (
    <div className="case-detail">
      <div className="page-header tight">
        <div className="breadcrumbs">
          <Link to="/cases" className="link">Cases</Link>
          <span className="sep">/</span>
          <span>{c.id}</span>
        </div>
        <div className="case-headline">
          <h1>{c.fields?.customer_name?.value ?? 'Unidentified customer'}</h1>
          <RiskBadge risk={c.routing.risk} />
          <StatusBadge status={c.status} />
        </div>
        <div className="case-meta">
          <span>{c.classification.label}</span>
          <span>·</span>
          <span>Confidence {Math.round(c.classification.confidence * 100)}%</span>
          <span>·</span>
          <span>{data.documents.length} document{data.documents.length === 1 ? '' : 's'}</span>
          <span>·</span>
          <span>Source: {c.source}</span>
          <span>·</span>
          <span>Created {new Date(c.createdAt).toLocaleString()}</span>
        </div>
      </div>

      <div className="case-actions">
        <a className="btn ghost" href={`/api/cases/${c.id}/export.json`}>Export JSON</a>
        {can('acknowledge') && c.exceptions.length > 0 && c.exceptions.some((e) => !e.acknowledged) ? (
          <button className="btn" onClick={acknowledge}>Acknowledge exceptions</button>
        ) : null}
        {can('reject') ? (
          <button className="btn ghost danger" onClick={reject} disabled={c.status === 'routed' || c.status === 'rejected'}>Reject</button>
        ) : null}
        {can('approve') ? (
          <button className="btn primary" onClick={approve} disabled={!canApprove}
            title={blocking.length ? 'Blocking exceptions must be acknowledged first' : ''}>
            Approve & route to {c.routing.queueLabel}
          </button>
        ) : null}
      </div>

      <div className="grid two-col">
        <section className="panel">
          <div className="panel-title">AI decision</div>
          <div className="kv">
            <div><span>Case type</span><span>{c.classification.label}{c.classificationOverridden ? <span className="pill">overridden</span> : null}</span></div>
            <div><span>Confidence</span><span><ConfidenceMeter value={c.classification.confidence} /></span></div>
            <div><span>Signals matched</span><span>{c.classification.signals?.length ? c.classification.signals.map((s) => <span key={s} className="chip">{s}</span>) : <span className="muted">none</span>}</span></div>
            <div><span>Proposed queue</span><span>{c.routing.queueLabel}</span></div>
            <div><span>Routing rationale</span>
              <ul className="reason-list">{c.routing.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </div>
          </div>
          {can('override_classification') ? (
            <div className="override-row">
              <label>Override classification
                <select value={classOverride} onChange={(e) => setClassOverride(e.target.value)}>
                  <option value="">—</option>
                  {rules && Object.entries(rules.caseTypes).map(([id, def]) => <option key={id} value={id}>{def.label}</option>)}
                </select>
              </label>
              <button className="btn" onClick={applyOverride} disabled={!classOverride}>Apply override</button>
            </div>
          ) : null}
        </section>

        <section className="panel">
          <div className="panel-title">Exceptions ({c.exceptions.length})</div>
          {c.exceptions.length === 0 ? <div className="muted">No exceptions raised.</div> :
            <ul className="exceptions">
              {c.exceptions.map((e, i) => (
                <li key={i} className={`exc sev-${e.severity}${e.acknowledged ? ' ack' : ''}`}>
                  <div className="exc-row">
                    <span className={`sev sev-${e.severity}`}>{e.severity}</span>
                    <span className="exc-code">{e.code}</span>
                    {e.blocking ? <span className="pill blocking">blocking</span> : null}
                    {e.acknowledged ? <span className="pill ack">ack</span> : null}
                  </div>
                  <div className="exc-msg">{e.message}</div>
                  {e.relatedCaseId ? <div className="exc-link"><Link to={`/cases/${e.relatedCaseId}`}>View related case</Link></div> : null}
                  {e.acknowledged ? <div className="muted exc-ackline">acknowledged by {e.acknowledgedBy} at {new Date(e.acknowledgedAt).toLocaleString()}</div> : null}
                </li>
              ))}
            </ul>
          }
        </section>
      </div>

      <div className="grid two-col">
        <section className="panel">
          <div className="panel-title">Extracted fields</div>
          <div className="fields-grid">
            {allFields.map((name) => {
              const f = c.fields[name];
              const isMissing = c.missing.includes(name);
              const editVal = edits[name] ?? f?.value ?? '';
              return (
                <label key={name} className={`field${isMissing ? ' missing' : ''}`}>
                  <span>{fieldLabel(name)}{isMissing ? <span className="missing-flag">required</span> : null}</span>
                  <input
                    value={editVal}
                    onChange={(e) => setEdits({ ...edits, [name]: e.target.value })}
                    placeholder={isMissing ? 'Missing — enter value' : 'optional'}
                    disabled={!can('edit_fields')}
                  />
                  <span className="field-meta">
                    {f ? <>conf {Math.round((f.confidence ?? 0) * 100)}% · {f.source ?? 'auto'}</> : <span className="muted">no value</span>}
                  </span>
                </label>
              );
            })}
          </div>
          {can('edit_fields') ? (
            <div className="field-actions">
              <button className="btn primary" onClick={saveFields} disabled={Object.keys(edits).length === 0}>Save edits</button>
              {Object.keys(edits).length ? <span className="muted">{Object.keys(edits).length} pending change(s)</span> : null}
            </div>
          ) : null}
        </section>

        <section className="panel">
          <div className="panel-title">Documents in case</div>
          <div className="doc-tabs">
            {data.documents.map((d) => (
              <button key={d.id} className={`doc-tab${d.id === activeDoc ? ' active' : ''}`} onClick={() => setActiveDoc(d.id)}>
                <div className="doc-tab-name">{d.filename}</div>
                <div className="doc-tab-sub">{d.documentType} · conf {Math.round(d.classification.confidence * 100)}%</div>
              </button>
            ))}
          </div>
          {doc ? (
            <div className="doc-view">
              <div className="doc-meta">
                <div><span className="muted">Type:</span> {doc.documentType}</div>
                <div><span className="muted">MIME:</span> {doc.mimeType}</div>
                <div><span className="muted">Classifier:</span> {doc.classification.label} ({Math.round(doc.classification.confidence * 100)}%)</div>
                <div><span className="muted">Signals:</span> {doc.classification.signals?.join(', ') || 'none'}</div>
              </div>
              <div className="doc-split">
                <div className="doc-text" title="Original OCR text">
                  <pre>{doc.text || '(no text — OCR pending)'}</pre>
                </div>
                <div className="doc-fields" title="Fields extracted from this document">
                  <div className="doc-fields-title">Per-document extraction</div>
                  {Object.keys(doc.extraction.fields).length === 0 ? <div className="muted">No fields extracted from this document.</div> :
                    Object.entries(doc.extraction.fields).map(([name, info]) => (
                      <div key={name} className="doc-field-row">
                        <span className="doc-field-name">{fieldLabel(name)}</span>
                        <span className="doc-field-value">{info.value}</span>
                        <span className="muted doc-field-conf">{Math.round(info.confidence * 100)}%</span>
                      </div>
                    ))
                  }
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <section className="panel">
        <div className="panel-title">Audit timeline</div>
        <ol className="timeline">
          {data.events.map((e) => (
            <li key={e.id} className="timeline-item">
              <div className="timeline-time">{new Date(e.ts).toLocaleString()}</div>
              <div className="timeline-body">
                <div className="timeline-type">{e.type}</div>
                <div className="timeline-summary">{e.summary}</div>
                <div className="timeline-actor">by <strong>{e.actor}</strong> ({e.role})</div>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
