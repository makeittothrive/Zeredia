import { useState, useEffect, useCallback } from 'react';
import { Landmark, CheckCircle, XCircle, ArrowDownLeft, ArrowUpRight, Clock } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { AED } from '../utils/helpers.js';
import { St, Spinner, ErrorMsg, EmptyState, CancelBankEntryDialog } from '../components/UI.jsx';
import * as api from '../api/index.js';
import { can } from '../utils/permissions.js';

const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// 2026-10-01 -> 01/10/2026
const dmy = (d) => {
  if (!d) return '—';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  return `${day}/${m}/${y}`;
};

const labelStyle = { fontSize: 10, color: T.muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 };
const dateInput = { ...s.inp, width: 150, padding: '6px 10px' };

const KIND_LABEL = { payment: 'Rent / Advance', income: 'Income', expense: 'Expense' };

// Bank entries awaiting an admin's check against the bank statement. A row
// shows on the day it was RECORDED (so a rent entered today with a
// transaction date of 01/10/2026 is listed today, with 01/10/2026 in "Date
// Entered"). Approving a row is what makes it count in the accounts.
export default function Reconciliation({ properties = [], user, onCancelled, onApproved }) {
  const isSA = can(user, 'reconciliation.approve'); // may approve / cancel
  const [filters, setFilters] = useState({ dateFrom: today(), dateTo: today(), status: 'pending', property: 'all' });
  const [data, setData] = useState({ summary: null, results: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null); // row key being approved, or 'all'
  const [cancelRow, setCancelRow] = useState(null); // row awaiting cancel confirmation
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.getReconciliation(filters));
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load bank transactions.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  const setFilter = (k, v) => setFilters(f => {
    const next = { ...f, [k]: v };
    if (k === 'dateFrom' && next.dateTo < v) next.dateTo = v;
    return next;
  });

  const approve = async (rows, key) => {
    setBusy(key);
    setError(null);
    try {
      await api.approveReconciliation(rows.map(r => ({ kind: r.kind, id: r.id })));
      // Tell the app so its cached payments / tenants / expenses / income are
      // re-fetched - otherwise other pages keep showing "pending approval".
      if (onApproved) onApproved([...new Set(rows.map(r => r.kind))]);
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to approve.');
    } finally {
      setBusy(null);
    }
  };

  // Cancels a pending bank entry (after the confirm dialog). A rent / advance
  // collection goes back to the receivables list (its balance is restored);
  // income / expense entries are simply removed.
  const confirmCancel = async () => {
    if (!cancelRow) return;
    setCancelBusy(true);
    setCancelError(null);
    try {
      await api.cancelReconciliation([{ kind: cancelRow.kind, id: cancelRow.id }]);
      const kind = cancelRow.kind;
      setCancelRow(null);
      await load();
      if (onCancelled) onCancelled(kind);
    } catch (err) {
      setCancelError(err?.response?.data?.message || 'Failed to cancel.');
    } finally {
      setCancelBusy(false);
    }
  };

  const pendingRows = data.results.filter(r => r.status === 'pending');
  const sm = data.summary;
  const columns = ['Name', 'Details', 'Property', 'Date Entered', 'Amount', 'Transaction No.', 'Status'];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Bank Reconciliation</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: '4px 0 0' }}>
            Bank entries recorded in the selected period. Only approved entries count in the accounts.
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
          <div style={labelStyle}>Recorded on</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="date" style={dateInput} value={filters.dateFrom} max={filters.dateTo} onChange={e => e.target.value && setFilter('dateFrom', e.target.value)} aria-label="From date"/>
            <span style={{ fontSize: 11, color: T.muted }}>to</span>
            <input type="date" style={dateInput} value={filters.dateTo} min={filters.dateFrom} onChange={e => e.target.value && setFilter('dateTo', e.target.value)} aria-label="To date"/>
          </div>
        </div>
        <button
          onClick={() => setFilters(f => ({ ...f, dateFrom: today(), dateTo: today() }))}
          style={{ ...s.btn, background: 'rgba(0,0,0,0.06)', color: T.txt, padding: '8px 12px', fontSize: 12 }}
        >
          Today
        </button>
        <div>
          <div style={labelStyle}>Status</div>
          <select style={{ ...s.sel, width: 130 }} value={filters.status} onChange={e => setFilter('status', e.target.value)}>
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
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
      </div>

      {sm && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, marginBottom: 16 }}>
          <St icon={Clock} label="Pending" value={sm.pendingCount} sub="awaiting approval" col={T.a}/>
          <St icon={ArrowDownLeft} label="Pending in" value={AED(sm.pendingIn)} sub="rent + income" col={T.g}/>
          <St icon={ArrowUpRight} label="Pending out" value={AED(sm.pendingOut)} sub="expenses" col={T.r}/>
        </div>
      )}

      {loading && data.results.length === 0 && <Spinner />}
      {!loading && error && <ErrorMsg msg={error} onRetry={load} />}
      {!loading && !error && data.results.length === 0 && (
        <EmptyState icon={Landmark} msg="No bank transactions." sub="Nothing was recorded by bank in this period for the selected filters." />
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
                  const key = `${r.kind}:${r.id}`;
                  const isOut = r.direction === 'out';
                  return (
                    <tr key={key}>
                      <td style={s.td}>
                        <div style={{ fontWeight: 600 }}>{r.name}</div>
                        <div style={{ fontSize: 10, color: T.muted }}>{KIND_LABEL[r.kind]}</div>
                      </td>
                      <td style={{ ...s.td, fontSize: 12 }}>{r.detail}</td>
                      <td style={{ ...s.td, fontSize: 12 }}>{r.property || '—'}</td>
                      <td style={{ ...s.td, fontSize: 12 }}>{dmy(r.dateEntered)}</td>
                      <td style={{ ...s.td, fontWeight: 700, color: isOut ? T.r : T.g }}>
                        {isOut ? '−' : '+'}{AED(r.amount)}
                      </td>
                      <td style={{ ...s.td, fontSize: 12 }}>{r.transactionNumber || '—'}</td>
                      <td style={s.td}>
                        {r.status === 'approved' ? (
                          <div>
                            <span style={{ ...s.pill, background: `${T.g}22`, color: T.g }}>Approved</span>
                            {r.approvedBy && <div style={{ fontSize: 10, color: T.muted, marginTop: 3 }}>by {r.approvedBy}</div>}
                          </div>
                        ) : isSA ? (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              onClick={() => approve([r], key)}
                              disabled={busy !== null}
                              style={{ ...s.btn, background: T.g, color: '#FFF', padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5, opacity: busy ? 0.6 : 1 }}
                            >
                              <CheckCircle size={12}/>{busy === key ? 'Approving…' : 'Approve'}
                            </button>
                            <button
                              onClick={() => { setCancelError(null); setCancelRow(r); }}
                              disabled={busy !== null}
                              style={{ ...s.btn, background: `${T.r}18`, color: T.r, padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5, opacity: busy ? 0.6 : 1 }}
                            >
                              <XCircle size={12}/>Cancel
                            </button>
                          </div>
                        ) : (
                          <span style={{ ...s.pill, background: `${T.a}22`, color: T.a }}>Pending</span>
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
      <CancelBankEntryDialog
        row={cancelRow}
        loading={cancelBusy}
        error={cancelError}
        onCancel={() => { setCancelRow(null); setCancelError(null); }}
        onConfirm={confirmCancel}
      />
    </div>
  );
}
