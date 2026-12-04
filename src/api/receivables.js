import client from './client.js';

// NOTE: mounted under apps.receivables.urls at /v1/receivables/.

export const getReceivables = (params) =>
  client.get('/v1/receivables/payments/', { params }).then(r => r.data);

export const getReceivablesSummary = (params) =>
  client.get('/v1/receivables/summary/', { params }).then(r => r.data);