import client from './client.js';

export const getMeta = () =>
  client.get('/v1/meta/').then(r => r.data);

export const getMetaByCategory = (category) =>
  client.get(`/v1/meta/${category}`).then(r => r.data);
