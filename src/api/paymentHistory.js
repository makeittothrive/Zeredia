import client from './client.js';

// ─── PAYMENT HISTORY (paid invoices, rolled up one line per customer) ──────
// Server-side paginated + filtered, same envelope shape as getTenantHistory.
// params: { q, property, type, method, dueFrom, dueTo, page, pageSize } -
// empty / 'all' values are dropped before the request is sent.
const normalizeRow = (r) => ({
  ...r,
  id: r.id,
  profileId: r.profile_id ?? null,
  name: r.name || 'Tenant',
  phone: r.phone || '—',
  properties: Array.isArray(r.properties) ? r.properties : [],
  invoiceCount: Number(r.invoice_count ?? 0),
  totalPaid: Number(r.total_paid ?? 0),
  cashTotal: Number(r.cash_total ?? 0),
  bankTotal: Number(r.bank_total ?? 0),
  lastPaymentDate: r.last_payment_date || null,
});

export const getPaymentHistory = ({ q, property, type, method, dueFrom, dueTo, page, pageSize } = {}) => {
  const raw = {
    q,
    property,
    type,
    method,
    due_from: dueFrom,
    due_to: dueTo,
    page,
    page_size: pageSize,
  };
  const params = Object.fromEntries(
    Object.entries(raw).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
  );
  return client.get('/v1/receivables/payment-history/', { params, rawResponse: true })
    .then(r => {
      const d = r.data || {};
      return {
        count: d.count ?? 0,
        page: d.page ?? 1,
        pageSize: d.page_size ?? 20,
        totalPages: d.total_pages ?? 1,
        results: (Array.isArray(d.results) ? d.results : []).map(normalizeRow),
      };
    });
};

// Full ledger for one customer's modal: every rent/advance invoice (paid
// or not) across all their tenancies, plus every Advance Return recorded
// against them. Never includes Broker Commission.
export const getPaymentHistoryDetail = (id) =>
  client.get(`/v1/receivables/payment-history/${id}/`)
    .then(r => {
      const d = r.data || {};
      return {
        id: d.id,
        profileId: d.profile_id ?? null,
        name: d.name || 'Tenant',
        phone: d.phone || '—',
        email: d.email || '',
        isBlacklisted: !!d.is_blacklisted,
        blacklistedReason: d.blacklisted_reason || '',
        tenancies: (d.tenancies || []).map(t => ({
          id: t.id,
          propertyName: t.property_name,
          roomNumber: t.room_number,
          checkIn: t.check_in,
          checkOut: t.check_out,
          status: t.status,
        })),
        payments: (d.payments || []).map(p => ({
          ...p,
          amt: Number(p.amount ?? 0),
          collected: Number(p.collected_amount ?? 0),
          balance: Number(p.balance ?? 0),
          transactions: (p.transactions || []).map(tx => ({ ...tx, amt: Number(tx.amount ?? 0) })),
          isEdited: !!p.is_edited,
          // Saved manual edits, newest first: { id, created_at, edited_by, reason, before, after }
          edits: Array.isArray(p.edits) ? p.edits : [],
        })),
        advanceReturns: (d.advance_returns || []).map(e => ({
          ...e,
          amt: Number(e.amount ?? 0),
        })),
        totals: d.totals
          ? {
              totalBilled: Number(d.totals.total_billed ?? 0),
              totalCollected: Number(d.totals.total_collected ?? 0),
              totalAdvanceReturned: Number(d.totals.total_advance_returned ?? 0),
            }
          : null,
      };
    });

// Saves a manual correction to ONE paid / partially paid invoice from the
// Payment History modal. The backend applies it to that invoice and its
// collections (reports / reconciliation follow) and keeps every
// edit so the history can be shown later.
// data: { period_label, amount, due_date, transactions: [{ id, amount, method, date }], reason }
export const editPaymentHistoryRecord = (paymentId, data) =>
  client.patch(`/v1/receivables/payment-history/payments/${paymentId}/`, data).then(r => r.data);
