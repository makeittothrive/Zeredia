import client from './client.js';

// Super-admin only. GET -> { catalog: [{id,label,actions:[{code,label}]}], roles: { staff: [codes] } }
export const getRolePermissions = () =>
  client.get('/v1/auth/role-permissions/').then(r => r.data);

// Replaces the permission set of one designation (only "staff" is editable).
export const saveRolePermissions = (role, permissions) =>
  client.put('/v1/auth/role-permissions/', { role, permissions }).then(r => r.data);
