// Designation-based permissions. The backend returns `user.permissions`
// (a list of codes). Super admin receives every code, staff receive whatever
// the Staff designation was granted on the Permissions page.
//
// The backend enforces all of this too; these helpers only decide what the UI
// shows.

export const can = (user, code) => !!user?.permissions?.includes(code);

export const canAny = (user, codes = []) => codes.some(c => can(user, c));

// Sidebar / route table: one entry per page, with the code needed to see it.
export const PAGES = [
  { id: 'dashboard', path: '/dashboard', perm: 'dashboard.view' },
  { id: 'properties', path: '/properties', perm: 'properties.view' },
  { id: 'rooms', path: '/rooms', perm: 'rooms.view' },
  { id: 'tenants', path: '/tenants', perm: 'tenants.view' },
  { id: 'bookings', path: '/bookings', perm: 'bookings.view' },
  { id: 'vacating', path: '/vacating', perm: 'vacating.view' },
  { id: 'history', path: '/history', perm: 'history.view' },
  { id: 'receivables', path: '/receivables', perm: 'receivables.view' },
  { id: 'payment-history', path: '/payment-history', perm: 'payment_history.view' },
  { id: 'bad-debt', path: '/bad-debt', perm: 'bad_debt.view' },
  { id: 'expenses', path: '/expenses', perm: 'expenses.view' },
  { id: 'reconciliation', path: '/reconciliation', perm: 'reconciliation.view' },
  { id: 'reports', path: '/reports', perm: 'reports.view' },
  { id: 'brokers', path: '/brokers', perm: 'brokers.view' },
];

export const isSuperAdmin = (user) => user?.role === 'super_admin';

export const canSeePage = (user, id) => {
  if (id === 'staff' || id === 'permissions') return isSuperAdmin(user);
  const page = PAGES.find(p => p.id === id);
  return page ? can(user, page.perm) : false;
};

// Where to send someone who opens "/" or a page they can't access.
export const firstAllowedPath = (user) =>
  PAGES.find(p => can(user, p.perm))?.path ?? null;

// Which loaded resource needs which permission (so a user without access to a
// page never triggers a request that would only come back 403).
const RESOURCE_PERMS = {
  tenants: ['tenants.view', 'bookings.view', 'receivables.view', 'vacating.view'],
  payments: ['receivables.view'],
  customIncome: ['receivables.view'],
  expenses: ['expenses.view'],
  brokerPayments: ['brokers.view'],
};

export const canLoadResource = (user, key) => {
  if (key === 'staff') return isSuperAdmin(user);
  const needed = RESOURCE_PERMS[key];
  return needed ? canAny(user, needed) : true;
};
