import { useState, useEffect, useCallback } from 'react';
import { Ban, CheckCircle, XCircle, Clock, Search, X } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { AED } from '../utils/helpers.js';
import { St, Spinner, ErrorMsg, EmptyState } from '../components/UI.jsx';
import * as api from '../api/index.js';
import { can } from '../utils/permissions.js';

// 2026-10-01 -> 01/10/2026
const dmy = (d) => {
  if (!d) return '—';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  return `${day}/${m}/${y}`;
};

const labelStyle = { fontSize: 10, color: T.muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 };
const dateInput = { ...s.inp, width: 150, padding: '6px 10px' };

const STATUS = {
  pending: { label: 'Pending', col: T.a },
  approved: { label: 'Approved', col: T.g },
  rejected: { label: 'Rejected', col: T.r },
};

// Bad debt recorded from the Receivables "Record Payment" modals (method "Bad Debt").
// No money was received, so it never counts as income. An entry stays PENDING until an
// admin approves it here - only then is the amount written off the invoice. Rejecting it
// leaves the invoice exactly as it was. Staff see their own property's entries (read-only).
export default function BadDebt({ properties = [], user, onChanged }) {
  const isSA = can(user, 'bad_debt.decide'); // may approve / reject
  const [filters, setFilters] = useState({ status: 'all', property: 'all', q: '', dateFrom: '', dateTo: '' });
  const [search, setSearch] = useState('');
  const [data, setData] = useState({ summary: null, results: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null); // row id being decided, or 'all'
  const [rejectRow, setRejectRow] = useState(null);
  const [reason, setReason] = useState('');
  const [rejectBusy, setRejectBusy] = useState(false);
  const [rejectError, setRejectError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.getBadDebts(filters));
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load bad debt.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  // Debounce the tenant-name search so each keystroke doesn't hit the server.
  useEffect(() => {
    const t = setTimeout(() => setFilters(f => (f.q === search.trim() ? f : { ...f, q: search.trim() })), 300);
    return () => clearTimeout(t);
  }, [search]);

  const setFilter = (k, v) => setFilters(f => {
    const next = { ...f, [k]: v };
    if (k === 'dateFrom' && next.dateTo && next.dateTo < v) next.dateTo = v;
    return next;
  });

  const approve = async (rows, key) => {
    setBusy(key);
    setError(null);
    try {
      await api.approveBadDebts(rows.map(r => r.id));
      // Approved bad debt is written off its invoice - refresh receivables / tenants.
      if (onChanged) onChanged();
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to approve.');
    } finally {
      setBusy(null);
    }
  };

  const confirmReject = async () => {
    if (!rejectRow) return;
    setRejectBusy(true);
    setRejectError(null);
    try {
      await api.rejectBadDebts([rejectRow.id], reason.trim());
      setRejectRow(null);
      setReason('');
      if (onChanged) onChanged();
      await load();
    } catch (err) {
      setRejectError(err?.response?.data?.message || 'Failed to reject.');
    } finally {
      setRejectBusy(false);
    }
  };

  const pendingRows = data.results.filter(r => r.status === 'pending');
  const sm = data.summary;
  const columns = ['Tenant', 'Property', 'Invoice', 'Invoice Amount', 'Bad Debt', 'Date', 'Reason', 'Recorded By', 'Status'];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Bad Debt</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: '4px 0 0' }}>
            Amounts recorded as bad debt from Receivables. An entry is written off its invoice only once an admin approves it; it is never counted as income.
          </p>
        </div>
        {isSA && pendingRows.length > 0 && (
          <button
            onClick={() => approve(pendingRows, 'all')}
            disabled={busy !== null}
            style={{ ...s.btn, background: T.g, color: '#FFF', display: 'flex', alignItems: 'center', gap: 6, opacity: busy ? 0.6 : 1 }}
          >
            <CheckCircle size={14}/>{busy === 'all' ? 'Approving…' : `Approve all pending (${pendingRows.length})`}
          </button>
        )}
      </div>

      <div style={{ ...s.card, padding: 14, marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <div style={labelStyle}>Search tenant</div>
          <div style={{ position: 'relative' }}>
            <Search size={13} color={T.muted} style={{ position: 'absolute', left: 9, top: 10 }}/>
            <input style={{ ...s.inp, width: 190, paddingLeft: 28 }} value={search} onChange={e => setSearch(e.target.value)} placeholder="Tenant name…"/>
          </div>
        </div>
        <div>
          <div style={labelStyle}>Status</div>
          <select style={{ ...s.sel, width: 130 }} value={filters.status} onChange={e => setFilter('status', e.target.value)}>
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        {isSA && (
          <div>
            <div style={labelStyle}>Property</div>
            <select style={{ ...s.sel, width: 170 }} value={filters.property} onChange={e => setFilter('property', e.target.value)}>
              <option value="all">All Properties</option>
              {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <div style={labelStyle}>Date</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="date" style={dateInput} value={filters.dateFrom} max={filters.dateTo || undefined} onChange={e => setFilter('dateFrom', e.target.value)} aria-label="From date"/>
            <span style={{ fontSize: 11, color: T.muted }}>to</span>
            <input type="date" style={dateInput} value={filters.dateTo} min={filters.dateFrom || undefined} onChange={e => setFilter('dateTo', e.target.value)} aria-label="To date"/>
          </div>
        </div>
        {(filters.dateFrom || filters.dateTo) && (
          <button
            onClick={() => setFilters(f => ({ ...f, dateFrom: '', dateTo: '' }))}
            style={{ ...s.btn, background: 'rgba(0,0,0,0.06)', color: T.txt, padding: '8px 12px', fontSize: 12 }}
          >
            Clear dates
          </button>
        )}
      </div>

      {sm && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, marginBottom: 16 }}>
          <St icon={Clock} label="Pending approval" value={AED(sm.pendingAmount)} sub={`${sm.pendingCount} ${sm.pendingCount === 1 ? 'entry' : 'entries'}`} col={T.a}/>
          <St icon={Ban} label="Written off" value={AED(sm.approvedAmount)} sub={`${sm.approvedCount} approved`} col={T.r}/>
          <St icon={XCircle} label="Rejected" value={AED(sm.rejectedAmount)} sub={`${sm.rejectedCount} rejected`} col={T.muted}/>
        </div>
      )}

      {loading && data.results.length === 0 && <Spinner />}
      {!loading && error && <ErrorMsg msg={error} onRetry={load} />}
      {!loading && !error && data.results.length === 0 && (
        <EmptyState icon={Ban} msg="No bad debt." sub="Nothing has been recorded as bad debt for the selected filters." />
      )}

      {data.results.length > 0 && (
        <div style={{ ...s.card, opacity: loading ? 0.6 : 1, transition: 'opacity 0.15s' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={s.tbl}>
              <thead>
                <tr>{columns.map(h => <th key={h} style={s.th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {data.results.map(r => {
                  const st = STATUS[r.status] || STATUS.pending;
                  return (
                    <tr key={r.id}>
                      <td style={s.td}>
                        <div style={{ fontWeight: 600 }}>{r.tenantName}</div>
                        {r.roomNumber && <div style={{ fontSize: 10, color: T.muted }}>Rm {r.roomNumber}</div>}
                      </td>
                      <td style={{ ...s.td, fontSize: 12 }}>{r.propertyName || '—'}</td>
                      <td style={{ ...s.td, fontSize: 12 }}>
                        <div>{r.period}</div>
                        <div style={{ fontSize: 10, color: T.muted }}>{r.paymentType === 'advance' ? 'Advance' : 'Rent'}</div>
                      </td>
                      <td style={{ ...s.td, fontSize: 12 }}>
                        {AED(r.invoiceAmount)}
                        <div style={{ fontSize: 10, color: T.muted }}>Balance {AED(r.invoiceBalance)}</div>
                      </td>
                      <td style={{ ...s.td, fontWeight: 700, color: T.r }}>{AED(r.amount)}</td>
                      <td style={{ ...s.td, fontSize: 12 }}>{dmy(r.date)}</td>
                      <td style={{ ...s.td, fontSize: 12, maxWidth: 200 }}>{r.note || '—'}</td>
                      <td style={{ ...s.td, fontSize: 12 }}>
                        {r.recordedBy || '—'}
                        <div style={{ fontSize: 10, color: T.muted }}>{dmy(r.recordedAt)}</div>
                      </td>
                      <td style={s.td}>
                        {r.status === 'pending' && isSA ? (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              onClick={() => approve([r], r.id)}
                              disabled={busy !== null}
                              style={{ ...s.btn, background: T.g, color: '#FFF', padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5, opacity: busy ? 0.6 : 1 }}
                            >
                              <CheckCircle size={12}/>{busy === r.id ? 'Approving…' : 'Approve'}
                            </button>
                            <button
                              onClick={() => { setRejectError(null); setReason(''); setRejectRow(r); }}
                              disabled={busy !== null}
                              style={{ ...s.btn, background: `${T.r}18`, color: T.r, padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5, opacity: busy ? 0.6 : 1 }}
                            >
                              <XCircle size={12}/>Reject
                            </button>
                          </div>
                        ) : (
                          <div>
                            <span style={{ ...s.pill, background: `${st.col}22`, color: st.col }}>{st.label}</span>
                            {r.decidedBy && <div style={{ fontSize: 10, color: T.muted, marginTop: 3 }}>by {r.decidedBy} · {dmy(r.decidedAt)}</div>}
                            {r.status === 'rejected' && r.decisionNote && <div style={{ fontSize: 10, color: T.muted, marginTop: 2 }}>{r.decisionNote}</div>}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rejectRow && (
        <div style={s.modal} onClick={e => e.target === e.currentTarget && !rejectBusy && setRejectRow(null)}>
          <div style={{ ...s.mbox, maxWidth: 440, padding: 28 }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', marginBottom: 18 }}>
              <div style={{ background: `${T.r}18`, borderRadius: 12, padding: 10, display: 'flex', flexShrink: 0 }}>
                <XCircle size={20} color={T.r}/>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: T.txt, marginBottom: 4 }}>Reject this bad debt?</div>
                <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.5 }}>
                  {AED(rejectRow.amount)} for <b style={{ color: T.txt }}>{rejectRow.tenantName}</b> ({rejectRow.period}) will not be written off. The invoice stays outstanding as before.
                </div>
              </div>
              <button onClick={() => setRejectRow(null)} disabled={rejectBusy} style={{ background: 'none', border: 'none', color: T.muted, cursor: 'pointer', padding: 0 }}>
                <X size={18}/>
              </button>
            </div>
            <div style={labelStyle}>Reason (optional)</div>
            <input style={{ ...s.inp, marginBottom: 14 }} value={reason} onChange={e => setReason(e.target.value)} maxLength={255} placeholder="Why is this rejected?"/>
            {rejectError && (
              <div style={{ background: `${T.r}0F`, border: `1px solid ${T.r}33`, borderRadius: 10, padding: '10px 12px', marginBottom: 14, fontSize: 12, color: T.r }}>
                {rejectError}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setRejectRow(null)} disabled={rejectBusy} style={{ ...s.btn, background: 'rgba(0,0,0,0.06)', color: T.muted }}>Go Back</button>
              <button onClick={confirmReject} disabled={rejectBusy} style={{ ...s.btn, background: T.r, color: '#FFF', display: 'flex', alignItems: 'center', gap: 5, opacity: rejectBusy ? 0.6 : 1 }}>
                <XCircle size={13}/>{rejectBusy ? 'Rejecting…' : 'Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
