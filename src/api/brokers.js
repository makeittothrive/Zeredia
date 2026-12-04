import client from './client.js';

// Brokers now have a real Broker model on the backend (apps.brokers.models.Broker).
// The summary endpoint groups each broker's *tenants*
// (apps.brokers.services.brokers_summary), which is what the Brokers page's
// table needs (commission/paid/balance per broker); createBroker below hits
// the plain Broker CRUD endpoint for the "Create Broker" modal.

export const getBrokersSummary = (params) =>
  client.get('/v1/brokers/summary/', { params }).then(r => r.data);

// `data` is { name, isStaff } from the Create Broker modal - `isStaff` maps
// to Broker.is_staff, the "Staff Broker" checkbox (the commission-rate
// condition in BrokerSettings.rate_for_tenant()), set directly here rather
// than derived from any staff account.
export const createBroker = (data) =>
  client
    .post('/v1/brokers/brokers/', {
      name: data.name,
      isStaff: !!data.isStaff,
    })
    .then(r => r.data);

export const getBrokerPayments = (params) =>
  client.get('/v1/brokers/payments/', { params }).then(r => r.data);

// `data` is { tenantId, amt, date, method } from RecordBrokerPaymentModal -
// remapped here to the backend's field names (tenant, amount) rather than
// changing the modal, since every other api/*.js file does its own
// frontend-shape -> backend-shape translation at this layer.
export const createBrokerPayment = (data) =>
  client
    .post('/v1/brokers/payments/', {
      tenant: data.tenantId ?? data.tenant,
      // The property whose books pay this commission (e.g. head office) -
      // the mirrored Broker Commission expense is booked against it.
      property: data.propertyId ?? data.property,
      amount: data.amt ?? data.amount,
      date: data.date,
      method: data.method,
      transaction_number: data.method === 'bank' ? (data.transactionNumber ?? '') : '',
    })
    .then(r => r.data);

export const deleteBrokerPayment = (id) =>
  client.delete(`/v1/brokers/payments/${id}/`).then(r => r.data);

export const getBrokerSettings = () =>
  client.get('/v1/brokers/settings/').then(r => r.data);

export const updateBrokerSettings = (data) =>
  client.patch('/v1/brokers/settings/', data).then(r => r.data);
