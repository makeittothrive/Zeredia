import client from './client.js';

// ─── BANK RECONCILIATION ──────────────────────────────────────────────────
// GET  /v1/receivables/reconciliation/?date_from&date_to&status&property
//   Lists every BANK entry (rent/advance collections, custom income,
//   expenses) by the day it was RECORDED in the system - not by the
//   transaction date typed into the form (that one is `date_entered`).
// POST /v1/receivables/reconciliation/approve/  { items: [{ kind, id }] }
//   Admin only. Approved entries start counting in the accounts.
const normalizeRow = (r) => ({
  ...r,
  amount: Number(r.amount ?? 0),
  transactionNumber: r.transaction_number || '',
  dateEntered: r.date_entered,
  recordedAt: r.recorded_at,
  approvedBy: r.approved_by || null,
});

export const getReconciliation = ({ dateFrom, dateTo, status, property } = {}) => {
  const params = { date_from: dateFrom, date_to: dateTo, status, property };
  Object.keys(params).forEach(k => (params[k] === undefined || params[k] === '' || params[k] === 'all') && delete params[k]);
  // `status: 'all'` is the server default, so it is dropped above.
  return client.get('/v1/receivables/reconciliation/', { params, rawResponse: true }).then(r => ({
    summary: {
      count: r.data.summary.count,
      pendingCount: r.data.summary.pending_count,
      pendingIn: Number(r.data.summary.pending_in ?? 0),
      pendingOut: Number(r.data.summary.pending_out ?? 0),
      totalIn: Number(r.data.summary.total_in ?? 0),
      totalOut: Number(r.data.summary.total_out ?? 0),
    },
    results: (r.data.results || []).map(normalizeRow),
  }));
};

// POST /v1/receivables/reconciliation/cancel/  { items: [{ kind, id }] }
//   Admin only, pending entries only. The entry is removed; a cancelled rent /
//   advance collection puts its invoice back on the receivables list.
export const cancelReconciliation = (items) =>
  client.post('/v1/receivables/reconciliation/cancel/', { items }).then(r => r.data);

// items: [{ kind: 'payment' | 'income' | 'expense', id }]
export const approveReconciliation = (items) =>
  client.post('/v1/receivables/reconciliation/approve/', { items }).then(r => r.data);
