import client from './client.js';

export const normalizeRoom = (r) => {
  if (!r || typeof r !== 'object') return null;

  const extractText = (val, fallback = '') => {
    if (val == null) return fallback;
    if (typeof val === 'string' || typeof val === 'number') return String(val);
    if (typeof val === 'object') return val.label || val.name || val.title || val.code || val.id || fallback;
    return fallback;
  };

  const propId = r.p ?? r.property?.id ?? (typeof r.property === 'object' ? r.property?.id : r.property) ?? r.property_id;
  const propName = r.propertyName || r.property_name || (typeof r.property === 'object' ? r.property?.name : null);

  const rawAssets = Array.isArray(r.assets)
    ? r.assets
    : typeof r.assets === 'string'
      ? r.assets.split(',').map(a => a.trim()).filter(Boolean)
      : [];

  const safeAssets = rawAssets.map(a => extractText(a)).filter(Boolean);

  const rawTenants = Array.isArray(r.activeTenants)
    ? r.activeTenants
    : Array.isArray(r.active_tenants)
      ? r.active_tenants
      : [];

  const safeTenants = rawTenants.map(t => {
    if (typeof t === 'string' || typeof t === 'number') return { id: t, name: String(t) };
    if (t && typeof t === 'object') {
      const name = t.name || `${t.first_name || ''} ${t.last_name || ''}`.trim() || t.tenant_name || t.tenant?.name || 'Tenant';
      return { ...t, id: t.id ?? name, name };
    }
    return { name: 'Tenant' };
  });

  const rawStatus = extractText(r.effectiveStatus || r.effective_status || r.status, 'vacant');

  return {
    ...r,
    id: r.id,
    p: propId,
    propertyName: propName,
    no: r.no ?? r.number ?? r.room_number ?? r.code ?? '—',
    fl: r.fl ?? r.floor ?? 1,
    type: extractText(r.type || r.room_type, 'Standard'),
    // Keep the real room-type UUID; `type` above is flattened to the display name.
    typeId: (typeof r.room_type === 'object' ? r.room_type?.id : null) ?? (typeof r.type === 'object' ? r.type?.id : null) ?? r.typeId ?? r.room_type_id ?? null,
    term: extractText(r.term || r.rent_term || r.rental_term, 'Monthly'),
    rent: Number(r.rent || r.listed_rent || r.price || 0),
    status: rawStatus,
    effectiveStatus: rawStatus,
    // Scheduled shift INTO this room (not really vacant): { tenant, fromRoom, date, tenantCheckOut } | null
    incomingShift: (() => {
      const sh = r.incomingShift || r.incoming_shift;
      if (!sh) return null;
      return { tenant: sh.tenant, fromRoom: sh.fromRoom ?? sh.from_room, date: sh.date, tenantCheckOut: sh.tenantCheckOut ?? sh.tenant_check_out ?? null };
    })(),
    assets: safeAssets,
    activeTenants: safeTenants,
    discountSchedule: Array.isArray(r.discountSchedule || r.discount_schedule) ? (r.discountSchedule || r.discount_schedule) : []
  };
};

const extractList = (data) => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.results)) return data.results;
  if (Array.isArray(data.data)) return data.data;
  if (Array.isArray(data.rooms)) return data.rooms;
  return [];
};

export const getRooms = (params) =>
  client.get('/v1/rooms', { params })
    .then(r => extractList(r.data).map(normalizeRoom).filter(Boolean));

export const getRoom = (id) =>
  client.get(`/v1/rooms/${id}`).then(r => normalizeRoom(r.data?.data || r.data));

export const createRoom = (data) =>
  client.post('/v1/rooms/', data).then(r => normalizeRoom(r.data?.data || r.data));

export const updateRoom = (id, data) =>
  client.put(`/v1/rooms/${id}/`, data).then(r => normalizeRoom(r.data?.data || r.data));

export const deleteRoom = (id) =>
  client.delete(`/v1/rooms/${id}/`).then(r => r.data);