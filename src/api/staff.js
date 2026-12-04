import client from './client.js';

// "Staff" here is just apps.accounts.User (role=staff or super_admin) -
// there's no separate Staff model on the backend, so this file translates
// between the frontend's flat {name, prop, roleLabel} shape and the
// backend's {full_name (derived), property, role} shape, same pattern as
// tenants.js's normalize/denormalize helpers.

const normalizeStaff = (u) => {
  if (!u || typeof u !== 'object') return null;
  const prop = typeof u.property === 'object' ? u.property : null;
  return {
    ...u,
    id: u.id,
    name: u.full_name || `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.username,
    username: u.username,
    role: u.role,
    prop: prop?.id ?? u.property ?? null,
    propertyName: prop?.name || null,
  };
};

// Splits the form's single "name" field into first/last for the backend,
// maps "prop" -> "property" (empty string -> null so super_admin accounts
// and unrestricted staff don't send an invalid FK value), and drops
// "password" entirely when blank so edits without a new password don't
// fail the backend's min-length validation.
const denormalizeStaff = (f) => {
  const [first_name = '', ...rest] = (f.name || '').trim().split(' ');
  const payload = {
    username: f.username,
    first_name,
    last_name: rest.join(' '),
    role: f.role,
    property: f.prop || null,
  };
  if (f.password) payload.password = f.password;
  return payload;
};

export const getStaff = (params) =>
  client.get('/v1/auth/users/', { params }).then(r => (Array.isArray(r.data) ? r.data : r.data.results || []).map(normalizeStaff));

export const getStaffById = (id) =>
  client.get(`/v1/auth/users/${id}/`).then(r => normalizeStaff(r.data));

export const createStaff = (data) =>
  client.post('/v1/auth/users/', denormalizeStaff(data)).then(r => normalizeStaff(r.data));

export const updateStaff = (id, data) =>
  client.patch(`/v1/auth/users/${id}/`, denormalizeStaff(data)).then(r => normalizeStaff(r.data));

export const deleteStaff = (id) =>
  client.delete(`/v1/auth/users/${id}/`).then(r => r.data);
