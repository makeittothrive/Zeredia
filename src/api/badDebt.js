import client from './client.js';

// ─── BAD DEBT ─────────────────────────────────────────────────────────────
// Recorded from the Receivables "Record Payment" modals with method 'bad_debt'
// (see api/payments.js recordPaymentTransaction). Nothing is collected: the
// entry is PENDING until an admin approves it here, and only then is the
// amount written off the invoice. Rejected entries leave the invoice as it was.
//
// GET  /v1/receivables/bad-debt/?status&property&q&date_from&date_to
// POST /v1/receivables/bad-debt/approve/  { ids }               (admin)
// POST /v1/receivables/bad-debt/reject/   { ids, reason }       (admin)
const normalizeRow = (r) => ({
  id: r.id,
  status: r.status,                       // pending | approved | rejected
  amount: Number(r.amount ?? 0),
  date: r.date,                           // the date typed in when recording
  note: r.note || '',
  recordedAt: r.recorded_at,
  recordedBy: r.recorded_by || null,
  decidedBy: r.decided_by || null,
  decidedAt: r.decided_at || null,
  decisionNote: r.decision_note || '',
  tenantId: r.tenant_id,
  tenantName: r.tenant_name,
  roomNumber: r.room_number,
  propertyId: r.property_id,
  propertyName: r.property,
  paymentId: r.payment_id,
  paymentType: r.payment_type,            // rent | advance
  period: r.period_label,
  invoiceAmount: Number(r.invoice_amount ?? 0),
  invoiceBalance: Number(r.invoice_balance ?? 0),
});

export const getBadDebts = ({ status, property, q, dateFrom, dateTo } = {}) => {
  const params = { status, property, q, date_from: dateFrom, date_to: dateTo };
  Object.keys(params).forEach(k => (params[k] === undefined || params[k] === '' || params[k] === 'all') && delete params[k]);
  return client.get('/v1/receivables/bad-debt/', { params, rawResponse: true }).then(r => {
    const sm = r.data.summary || {};
    return {
      summary: {
        pendingCount: sm.pending_count ?? 0,
        pendingAmount: Number(sm.pending_amount ?? 0),
        approvedCount: sm.approved_count ?? 0,
        approvedAmount: Number(sm.approved_amount ?? 0),
        rejectedCount: sm.rejected_count ?? 0,
        rejectedAmount: Number(sm.rejected_amount ?? 0),
      },
      results: (r.data.results || []).map(normalizeRow),
    };
  });
};

export const approveBadDebts = (ids) =>
  client.post('/v1/receivables/bad-debt/approve/', { ids }).then(r => r.data);

export const rejectBadDebts = (ids, reason = '') =>
  client.post('/v1/receivables/bad-debt/reject/', { ids, reason }).then(r => r.data);
