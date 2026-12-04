import { useEffect, useState } from 'react';
import { History, CheckCircle } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { AED, fmt } from '../utils/helpers.js';
import { can } from '../utils/permissions.js';
import { Mo, Badge, MethodTag, Spinner, ErrorMsg, BlacklistBadge, EditBtn, FL } from '../components/UI.jsx';
import * as api from '../api/index.js';

// Only these rows (money actually collected) can be edited.
const isEditable = (py) => py.status === 'paid' || py.status === 'partial';

const METHODS = [{ id: 'cash', label: 'Cash' }, { id: 'bank', label: 'Bank' }];
const methodLabel = (m) => METHODS.find(x => x.id === m)?.label || m;
const fmtDateTime = (iso) => iso
  ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—';

// Human-readable list of what one saved edit changed (before -> after).
const describeChanges = (before = {}, after = {}) => {
  const out = [];
  if (before.period_label !== after.period_label) out.push(['Period', before.period_label, after.period_label]);
  if (Number(before.amount) !== Number(after.amount)) out.push(['Invoice amount', AED(before.amount), AED(after.amount)]);
  if (before.due_date !== after.due_date) out.push(['Due date', fmt(before.due_date), fmt(after.due_date)]);
  const prev = Object.fromEntries((before.transactions || []).map(t => [t.id, t]));
  (after.transactions || []).forEach(t => {
    const b = prev[t.id];
    if (!b) return;
    if (Number(b.amount) !== Number(t.amount)) out.push([`Paid amount (${fmt(b.date)})`, AED(b.amount), AED(t.amount)]);
    if (b.method !== t.method) out.push([`Method (${fmt(b.date)})`, methodLabel(b.method), methodLabel(t.method)]);
    if (b.date !== t.date) out.push(['Paid date', fmt(b.date), fmt(t.date)]);
  });
  return out;
};

// Inline editor for ONE paid / partially paid invoice. Saving never touches
// other invoices - it updates this invoice (and its collections) and logs the edit.
function EditRow({ py, onCancel, onSaved }) {
  const [label, setLabel] = useState(py.period_label || '');
  const [amount, setAmount] = useState(String(py.amt));
  const [due, setDue] = useState(py.due_date || '');
  // Only approved collections are editable (pending bank ones await reconciliation).
  const editableTx = py.transactions.filter(tx => tx.id && tx.approval_status !== 'pending');
  const [txs, setTxs] = useState(() => editableTx.map(tx => ({ id: tx.id, amount: String(tx.amt), method: tx.method, date: tx.date })));
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const setTx = (id, patch) => setTxs(list => list.map(x => (x.id === id ? { ...x, ...patch } : x)));
  const valid = label.trim() && parseFloat(amount) > 0 && due && txs.every(x => parseFloat(x.amount) > 0 && x.date);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.editPaymentHistoryRecord(py.id, {
        period_label: label.trim(),
        amount: parseFloat(amount),
        due_date: due,
        transactions: txs.map(x => ({ id: x.id, amount: parseFloat(x.amount), method: x.method, date: x.date })),
        reason: reason.trim(),
      });
      await onSaved();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to save the edit.');
      setSaving(false);
    }
  };

  return (
    <div style={{ background: '#FFFFFF', border: `1px solid ${T.bdr}`, borderRadius: 10, padding: 14, margin: '6px 0' }}>
      <div style={{ fontSize: 11, color: T.muted, marginBottom: 10 }}>
        Changes apply to this record only, and also update Reports and Reconciliation. Switching a payment to Bank sends it to Reconciliation for approval.
      </div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 4%' }}>
        <FL label="Period" half><input style={s.inp} value={label} maxLength={100} onChange={e => setLabel(e.target.value)}/></FL>
        <FL label="Invoice Amount (AED)" half><input style={s.inp} type="number" min="0" value={amount} onChange={e => setAmount(e.target.value)}/></FL>
        <FL label="Due Date" half><input style={s.inp} type="date" value={due} onChange={e => setDue(e.target.value)}/></FL>
      </div>

      {txs.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Payments received</div>
          {txs.map(x => (
            <div key={x.id} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 8 }}>
              <input style={s.inp} type="date" value={x.date} onChange={e => setTx(x.id, { date: e.target.value })} aria-label="Paid date"/>
              <select style={{ ...s.sel, width: '100%' }} value={x.method} onChange={e => setTx(x.id, { method: e.target.value })} aria-label="Method">
                {METHODS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
              <input style={s.inp} type="number" min="0" value={x.amount} onChange={e => setTx(x.id, { amount: e.target.value })} aria-label="Paid amount"/>
            </div>
          ))}
        </div>
      )}

      <FL label="Reason for edit (optional)">
        <input style={s.inp} value={reason} maxLength={255} placeholder="e.g. Corrected wrong amount entered" onChange={e => setReason(e.target.value)}/>
      </FL>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button onClick={onCancel} disabled={saving} style={{ ...s.btn, background: 'rgba(0,0,0,0.06)', color: T.muted }}>Cancel</button>
        <button onClick={save} disabled={saving || !valid} style={{ ...s.btn, background: T.gold, color: '#FFF', display: 'flex', alignItems: 'center', gap: 5, opacity: saving || !valid ? 0.6 : 1 }}>
          <CheckCircle size={13}/>{saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}

// Saved edit trail for one invoice (newest first).
function EditHistory({ edits }) {
  return (
    <div style={{ background: '#FFFFFF', border: `1px solid ${T.bdr}`, borderRadius: 8, padding: '8px 12px', margin: '6px 0', fontSize: 11 }}>
      {edits.map(e => (
        <div key={e.id} style={{ padding: '6px 0', borderBottom: `1px solid ${T.bdr}` }}>
          <div style={{ color: T.muted, marginBottom: 3 }}>
            {fmtDateTime(e.created_at)} · {e.edited_by || 'Unknown'}{e.reason ? ` · “${e.reason}”` : ''}
          </div>
          {describeChanges(e.before, e.after).map(([k, from, to]) => (
            <div key={k + from + to}>
              <span style={{ color: T.muted }}>{k}: </span>
              <span style={{ textDecoration: 'line-through', color: T.muted }}>{from}</span>
              <span> → </span>
              <span style={{ fontWeight: 600 }}>{to}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

const Box = ({ children }) => (
  <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 14 }}>{children}</div>
);

const Title = ({ children, color = T.muted }) => (
  <div style={{ fontSize: 10, color, marginBottom: 8, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
    {children}
  </div>
);

const Grid = ({ rows }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, background: T.bg, borderRadius: 10, padding: 14, marginBottom: 14 }}>
    {rows.map(([k, v, color]) => (
      <div key={k}>
        <div style={{ fontSize: 10, color: T.muted }}>{k}</div>
        <div style={{ fontSize: 13, fontWeight: 600, color: color || T.txt, wordBreak: 'break-word' }}>{v ?? '—'}</div>
      </div>
    ))}
  </div>
);

// Everything for one customer: every rent/advance invoice across every
// tenancy they've had (paid or not, so the full picture is visible) plus
// every Advance Return recorded against them. Broker Commission is
// deliberately never fetched or shown here - it isn't money paid by or
// owed to the customer.
export default function PaymentHistoryDetailModal({ row, user, onClose }) {
  const [d, setD] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [editingId, setEditingId] = useState(null);   // invoice currently being edited
  const [historyId, setHistoryId] = useState(null);   // invoice whose edit trail is open
  const canEdit = can(user, 'payment_history.edit');

  // Reload after a save without flashing the full-page spinner.
  const refreshQuietly = async () => {
    const fresh = await api.getPaymentHistoryDetail(row.id);
    setD(fresh);
    setEditingId(null);
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    api.getPaymentHistoryDetail(row.id)
      .then(r => { if (alive) setD(r); })
      .catch(err => { if (alive) setError(err?.response?.data?.message || 'Unable to load this customer\'s payment history.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [row.id, attempt]);

  const body = (() => {
    if (loading) return <Spinner/>;
    if (error) return <ErrorMsg msg={error} onRetry={() => setAttempt(a => a + 1)}/>;
    if (!d) return null;

    const tenancies = d.tenancies || [];
    const payments = d.payments || [];
    const advanceReturns = d.advanceReturns || [];
    const totals = d.totals || { totalBilled: 0, totalCollected: 0, totalAdvanceReturned: 0 };

    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          {d.isBlacklisted && <BlacklistBadge reason={d.blacklistedReason}/>}
          <span style={{ fontSize: 12, color: T.muted }}>
            {tenancies.length} tenanc{tenancies.length === 1 ? 'y' : 'ies'} on file
          </span>
        </div>

        <Grid rows={[
          ['Customer', d.name],
          ['Phone', d.phone],
          ['Email', d.email || '—'],
        ]}/>

        <Grid rows={[
          ['Total Billed', AED(totals.totalBilled)],
          ['Total Collected', AED(totals.totalCollected), T.g],
          ['Total Advance Returned', AED(totals.totalAdvanceReturned), T.r],
        ]}/>

        <Box>
          <Title>Tenancies</Title>
          {tenancies.length === 0 && <p style={{ fontSize: 12, color: T.muted, margin: 0 }}>No tenancies on file.</p>}
          {tenancies.map(t => (
            <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: `1px solid ${T.bdr}`, fontSize: 12, flexWrap: 'wrap', gap: 6 }}>
              <span>{t.propertyName} · Rm {t.roomNumber}</span>
              <span style={{ color: T.muted }}>{fmt(t.checkIn)} → {t.checkOut ? fmt(t.checkOut) : 'Present'}</span>
              <Badge v={t.status}/>
            </div>
          ))}
        </Box>

        <Box>
          <Title>Invoices — Rent &amp; Advance</Title>
          {payments.length === 0 && <p style={{ fontSize: 12, color: T.muted, margin: 0 }}>No invoices on file.</p>}
          {payments.map(py => (
            <div key={py.id} style={{ padding: '8px 0', borderBottom: `1px solid ${T.bdr}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, flexWrap: 'wrap', gap: 6 }}>
                <div>
                  <div style={{ fontSize: 12 }}>
                    {py.period_label} <span style={{ color: T.muted, fontSize: 10 }}>· {py.type}</span>
                    {py.isEdited && (
                      <button
                        onClick={() => setHistoryId(historyId === py.id ? null : py.id)}
                        title="View edit history"
                        style={{ marginLeft: 8, background: `${T.a}22`, color: T.a, border: 'none', borderRadius: 20, padding: '2px 8px', fontSize: 10, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                      >
                        <History size={10}/>Edited
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: 10, color: T.muted }}>
                    {py.property_name} · Rm {py.room_number} · Due {fmt(py.due_date)} · {AED(py.amt)}
                    {py.balance > 0 && py.collected > 0 ? ` · ${AED(py.balance)} left` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {canEdit && isEditable(py) && editingId !== py.id && <EditBtn onClick={() => { setEditingId(py.id); setHistoryId(null); }}/>}
                  <Badge v={py.status}/>
                </div>
              </div>
              {editingId === py.id ? (
                <EditRow py={py} onCancel={() => setEditingId(null)} onSaved={refreshQuietly}/>
              ) : (
                py.transactions.length > 0 && (
                  <div style={{ paddingLeft: 10, borderLeft: `2px solid ${T.bdr}` }}>
                    {py.transactions.map(tx => (
                      <div key={tx.id || tx.date} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: T.muted, padding: '2px 0' }}>
                        <span>{fmt(tx.date)}</span>
                        <MethodTag m={tx.method}/>
                        {tx.approval_status === 'pending'
                          ? <span style={{ color: T.muted, fontWeight: 600 }}>{AED(tx.amt)} · Pending approval</span>
                          : <span style={{ color: T.g, fontWeight: 600 }}>{AED(tx.amt)}</span>}
                      </div>
                    ))}
                  </div>
                )
              )}
              {historyId === py.id && py.edits.length > 0 && <EditHistory edits={py.edits}/>}
            </div>
          ))}
        </Box>

        <Box>
          <Title color={T.r}>Advance Returns</Title>
          {advanceReturns.length === 0 && <p style={{ fontSize: 12, color: T.muted, margin: 0 }}>No advance returns on file.</p>}
          {advanceReturns.map(e => (
            <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: `1px solid ${T.bdr}`, fontSize: 12, flexWrap: 'wrap', gap: 6 }}>
              <div>
                <div>{e.description || e.category_name}</div>
                <div style={{ fontSize: 10, color: T.muted }}>{e.property_name || 'Company-wide'} · {fmt(e.date)}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MethodTag m={e.method}/>
                <span style={{ color: T.r, fontWeight: 700 }}>{AED(e.amt)}</span>
              </div>
            </div>
          ))}
        </Box>
      </div>
    );
  })();

  return (
    <Mo title={`${row.name} — Payment History`} onClose={onClose} wide>
      {body}
    </Mo>
  );
}
