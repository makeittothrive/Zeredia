import client from './client.js';

export const getProperties = (params) =>
  client.get('/v1/properties', { params }).then(r => Array.isArray(r.data) ? r.data : (r.data.results || []));

export const getProperty = (id) =>
  client.get(`/v1/properties/${id}`).then(r => r.data);

export const createProperty = (data) =>
  client.post('/v1/properties/', data).then(r => r.data);

export const updateProperty = (id, data) =>
  client.put(`/v1/properties/${id}/`, data).then(r => r.data);

export const deleteProperty = (id) =>
  client.delete(`/v1/properties/${id}/`).then(r => r.data);
