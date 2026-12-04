import client from './client.js';

export const getDashboardStats = (params) =>
  client.get('/v1/dashboard/summary/', { params }).then(r => r.data);

export const getDashboardReceivables = (params) =>
  client.get('/v1/dashboard/receivables/', { params }).then(r => r.data);
