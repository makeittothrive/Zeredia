import client from './client.js';

// The API (ExpenseSerializer) returns `property`/`category` as nested
// objects and `amount`/`description` as full names, but the frontend
// pages (Expenses.jsx, Dashboard.jsx) were written against short keys
// (e.p, e.cat, e.amt, e.desc, e.isAdvanceReturn, e.isCommonExpense,
// e.allocatedAmt) that the API never actually sends. Without this
// normalizer every expense - including auto-created "Broker Commission"
// ones - renders with a blank category, "All Properties", and AED 0,
// because those fields are simply undefined on the raw response.
const normalizeExpense = (e) => {
  if (!e) return e;
  const cat = e.category || {};
  const amt = Number(e.amount ?? 0);
  const allocatedAmt = e.per_property_share != null ? Number(e.per_property_share) : null;
  return {
    ...e,
    p: e.property?.id ?? null,
    propertyName: e.property?.name ?? null,
    cat: cat.name ?? '',
    amt,
    desc: e.description ?? '',
    vendor: e.vendor ?? '',
    isAdvanceReturn: !!cat.is_advance_return,
    isCommonExpense: !!cat.splits_across_properties,
    isBrokerCommission: !!cat.is_broker_commission,
    allocatedAmt,
    displayAmt: allocatedAmt ?? amt,
    shareNote: allocatedAmt != null && allocatedAmt !== amt ? 'per-property share' : null,
  };
};

// Reverse direction: the Add/Edit Expense forms collect data as
// {p, tid, amt, cat, date, desc, vendor, method} (short keys, `cat`
// holding a category id or name), but the write serializer expects
// {property_id, category_id, tenant_id, amount, method, description,
// vendor, date}. `categories` is the meta.expenseCategories list so
// `cat` (whichever of id/name the caller has) can be resolved to a
// real category_id.
export const toExpensePayload = (data, categories = []) => {
  const cat = categories.find(c => c.id === data.cat || c.name === data.cat || c.label === data.cat);
  return {
    property_id: data.p ?? null,
    category_id: cat?.id ?? data.cat ?? data.category_id,
    tenant_id: data.tid ?? null,
    amount: data.amt != null ? Number(data.amt) : data.amount,
    method: data.method,
    description: data.desc ?? data.description ?? '',
    vendor: data.vendor ?? '',
    date: data.date,
    transaction_number: data.method === 'bank' ? (data.transaction_number ?? '') : '',
  };
};

export const getExpenses = (params) =>
  client.get('/v1/expenses/', { params }).then(r => (r.data || []).map(normalizeExpense));

export const getExpense = (id) =>
  client.get(`/v1/expenses/${id}/`).then(r => normalizeExpense(r.data));

export const createExpense = (data, categories = []) =>
  client.post('/v1/expenses/', toExpensePayload(data, categories)).then(r => normalizeExpense(r.data));

export const updateExpense = (id, data, categories = []) =>
  client.put(`/v1/expenses/${id}/`, toExpensePayload(data, categories)).then(r => normalizeExpense(r.data));

// Tenants (active or checked out) whose deposit refund is still pending,
// computed by the backend from advance payments received minus advance
// returns already recorded - never from the tenant record's stated advance.
export const getPendingAdvanceReturns = (params) =>
  client.get('/v1/expenses/pending-advance-returns/', { params }).then(r =>
    (r.data || []).map(x => ({
      id: x.tenant_id,
      name: x.name,
      status: x.status,
      propId: x.property_id,
      propName: x.property_name,
      roomId: x.room_id,
      roomNo: x.room_number,
      received: Number(x.received ?? 0),
      returned: Number(x.returned ?? 0),
      pending: Number(x.pending ?? 0),
    }))
  );

export const deleteExpense = (id) =>
  client.delete(`/v1/expenses/${id}/`).then(r => r.data);