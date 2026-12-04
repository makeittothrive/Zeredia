import client from './client.js';

// NOTE: CustomIncomeViewSet is mounted under apps.receivables.urls at
// /v1/receivables/custom-income/, not a top-level /custom-income route.

// Adds the short keys the pages read (amt, cat, p) and an isPending flag -
// bank income stays pending until an admin approves it on Reconciliation.
const normalizeIncome = (c) => {
  if (!c || typeof c !== 'object') return c;
  return {
    ...c,
    amt: Number(c.amt ?? c.amount ?? 0),
    cat: c.cat ?? c.category?.name ?? '',
    p: c.p ?? c.property?.id ?? null,
    isPending: c.approval_status === 'pending',
  };
};

export const getCustomIncome = (params) =>
  client.get('/v1/receivables/custom-income/', { params }).then(r => {
    const list = Array.isArray(r.data) ? r.data : (r.data?.results || []);
    return list.map(normalizeIncome);
  });

export const getCustomIncomeById = (id) =>
  client.get(`/v1/receivables/custom-income/${id}/`).then(r => normalizeIncome(r.data));

// The Add Custom Income form collects short keys ({p, amt, cat, note, method,
// date, transaction_number}); the API expects property_id / category_id / amount.
const toIncomePayload = (d) => ({
  property_id: d.property_id ?? d.p ?? null,
  category_id: d.category_id ?? d.cat,
  amount: d.amount ?? d.amt,
  note: d.note ?? '',
  method: d.method,
  date: d.date,
  transaction_number: d.method === 'bank' ? (d.transaction_number ?? '') : '',
});

export const createCustomIncome = (data) =>
  client.post('/v1/receivables/custom-income/', toIncomePayload(data)).then(r => r.data);

export const updateCustomIncome = (id, data) =>
  client.put(`/v1/receivables/custom-income/${id}/`, toIncomePayload(data)).then(r => r.data);

export const deleteCustomIncome = (id) =>
  client.delete(`/v1/receivables/custom-income/${id}/`).then(r => r.data);