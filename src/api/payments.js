import client from './client.js';

// NOTE: PaymentViewSet is mounted under the receivables app, so every
// route here lives at /v1/receivables/payments/..., not /payments.

// PaymentSerializer returns `tenant` (nested {id, full_name, room:{id,
// number, ..., property:{id, name}}}), `amount`, `due_date`,
// `period_label`, `collected_amount`, `balance`, plus `transactions`
// (each {amount, method, date}). But Receivables.jsx, the tenant-detail
// Payment History list, and RecordPaymentModal/RecordByRoomModal all
// read short keys instead - p.amt, p.due, p.per, p.ten, p.room, p.p,
// p.collected, tx.amt - none of which the API actually sends. Without
// this normalizer those are all `undefined`, and `undefined - 0`
// (e.g. in RecordPaymentModal's `rem` calc) evaluates to the number
// NaN, then `String(NaN)` seeds the "Amount to Record" input with the
// literal text "NaN" - which is what shows up as the pending balance.
const normalizePayment = (p) => {
  if (!p) return p;
  const room = p.tenant?.room || null;
  const amt = Number(p.amount ?? 0);
  const collected = Number(p.collected_amount ?? 0);
  const balance = p.balance != null ? Number(p.balance) : Math.max(amt - collected, 0);
  // Accounts view: pending bank payments are NOT counted until an admin approves them.
  const approvedCollected = p.approved_collected_amount != null ? Number(p.approved_collected_amount) : collected;
  const approvedBalance = p.approved_balance != null ? Number(p.approved_balance) : Math.max(amt - approvedCollected, 0);
  const pendingAmt = p.pending_amount != null ? Number(p.pending_amount) : Math.max(collected - approvedCollected, 0);
  return {
    ...p,
    amt,
    due: p.due_date,
    per: p.period_label,
    ten: p.tenant?.id ?? null,
    tenantName: p.tenant?.full_name ?? null,
    room: room?.id ?? null,
    roomNo: room?.number ?? null,
    p: room?.property?.id ?? null,
    collected,
    balance,
    approvedCollected,
    approvedBalance,
    pendingAmt,
    // Bad debt: approved = written off this invoice's balance (not income); pending = awaiting admin approval.
    badDebtAmt: Number(p.bad_debt_amount ?? 0),
    pendingBadDebt: Number(p.pending_bad_debt_amount ?? 0),
    transactions: (p.transactions || []).map(tx => ({ ...tx, amt: Number(tx.amount ?? 0) })),
  };
};

export const getPayments = (params) =>
  client.get('/v1/receivables/payments/', { params }).then(r => (r.data || []).map(normalizePayment));

export const getPayment = (id) =>
  client.get(`/v1/receivables/payments/${id}/`).then(r => normalizePayment(r.data));

export const createPayment = (data) =>
  client.post('/v1/receivables/payments/', data).then(r => normalizePayment(r.data));

export const updatePayment = (id, data) =>
  client.put(`/v1/receivables/payments/${id}/`, data).then(r => normalizePayment(r.data));

export const deletePayment = (id) =>
  client.delete(`/v1/receivables/payments/${id}/`).then(r => r.data);

// Records a single collection (full or partial) against a payment.
// tx must be { amount, method: 'cash' | 'bank' | 'bad_debt', date } (+ note for bad debt).
// A 'bad_debt' record moves no money: it waits for admin approval on the Bad Debt page.
export const recordPaymentTransaction = (payId, tx) =>
  client.post(`/v1/receivables/payments/${payId}/record-payment/`, tx).then(r => normalizePayment(r.data));