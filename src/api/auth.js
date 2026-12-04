import client from './client.js';

export const login = (username, password) =>
  client.post('/v1/auth/login/', { username, password }).then(r => r.data);

export const logout = () =>
  client.post('/v1/auth/logout/').then(r => r.data).catch(() => { });

export const getMe = () =>
  client.get('/v1/auth/me/').then(r => r.data);
