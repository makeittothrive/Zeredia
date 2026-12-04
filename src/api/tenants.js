import client from './client.js';

export const normalizeTenant = (t) => {
  if (!t || typeof t !== 'object') return null;

  const extractText = (val, fallback = '') => {
    if (val == null) return fallback;
    if (typeof val === 'string' || typeof val === 'number') return String(val);
    if (typeof val === 'object') return val.label || val.name || val.title || val.code || val.id || fallback;
    return fallback;
  };

  // The backend nests the room (and its property) inside the tenant:
  //   room: { id, number, floor, room_type: {id,name}, rent, rent_term,
  //           property: { id, name, ... } }
  // Older/other shapes (flat ids) are still tolerated.
  const roomObj = t.room && typeof t.room === 'object' ? t.room : null;
  const propObj = roomObj?.property && typeof roomObj.property === 'object'
    ? roomObj.property
    : (t.property && typeof t.property === 'object' ? t.property : null);

  const roomId = roomObj ? roomObj.id : (t.room ?? t.room_id);
  const propId = t.p ?? propObj?.id ?? (typeof roomObj?.property === 'number' ? roomObj.property : undefined) ?? t.property_id;
  const propName = t.propertyName || t.property_name || propObj?.name || null;
  const roomNo = t.roomNo || t.room_number || roomObj?.number || roomObj?.no || null;
  const roomType = extractText(roomObj?.room_type ?? t.roomType ?? t.room_type, '');
  const stVal = extractText(t.status || t.st, 'active');
  const termVal = extractText(t.term, 'monthly');

  // Backend sends `discount_periods` ({from_month,to_month,discounted_rent,note});
  // the UI works with { fromMonth, toMonth, discountedRent, note }.
  const discountSchedule = Array.isArray(t.discountSchedule)
    ? t.discountSchedule
    : (Array.isArray(t.discount_periods) ? t.discount_periods : []).map(d => ({
        fromMonth: d.from_month,
        toMonth: d.to_month,
        discountedRent: d.discounted_rent,
        note: d.note || '',
      }));

  // Room move history. The backend sends `room_shifts` (newest first, cancelled
  // moves excluded); already-normalized tenants carry `roomShifts` and pass through.
  const roomShifts = Array.isArray(t.roomShifts)
    ? t.roomShifts
    : (Array.isArray(t.room_shifts) ? t.room_shifts : []).map(sh => ({
        id: sh.id,
        status: sh.status,                       // scheduled | completed
        date: sh.shift_date,                     // the shifting date
        fromRoomId: sh.from_room_id,
        fromRoom: sh.from_room_number,
        fromFloor: sh.from_room_floor,
        toRoomId: sh.to_room_id,
        toRoom: sh.to_room_number,
        toFloor: sh.to_room_floor,
        propertyName: sh.property_name,
        fromRent: sh.from_listed_rent != null ? Number(sh.from_listed_rent) : null,
        toRent: sh.to_listed_rent != null ? Number(sh.to_listed_rent) : null,
        // Rent charged from the shifting date on (null on shifts made before rent changes existed).
        newRent: sh.new_rent != null ? Number(sh.new_rent) : null,
        discountSchedule: (sh.discount_periods || []).map(d => ({
          fromMonth: d.from_month,
          toMonth: d.to_month,
          discountedRent: d.discounted_rent,
          note: d.note || '',
        })),
        by: sh.shifted_by_name || '',
        createdAt: sh.created_at,
        completedAt: sh.completed_at,
      }));

  return {
    ...t,
    id: t.id,
    roomShifts,
    scheduledShift: roomShifts.find(sh => sh.status === 'scheduled') || null,
    p: propId,
    propertyName: propName,
    room: roomId,
    roomNo: roomNo,
    roomType: roomType,
    roomFloor: roomObj?.floor ?? t.roomFloor ?? null,
    roomRent: roomObj?.rent != null ? Number(roomObj.rent) : (t.roomRent ?? null),
    roomTerm: extractText(roomObj?.rent_term ?? t.roomTerm, ''),
    docs: Array.isArray(t.docs) ? t.docs : (Array.isArray(t.documents) ? t.documents : []),
    discountSchedule,
    name: t.full_name || t.name || `${t.first_name || ''} ${t.last_name || ''}`.trim() || 'Tenant',
    ph: t.ph || t.phone || '—',
    em: (t.em && t.em !== '—') ? t.em : (t.email || ''),
    idT: extractText(t.idT || t.id_type, 'Emirates ID'),
    idN: t.idN || t.id_number || '',
    ci: t.ci || t.check_in || '',
    co: t.co || t.check_out || '',
    adv: Number(t.adv || t.advance_amount || 0),
    advRet: Number(t.advRet || t.advance_returned || 0),
    advRecv: Number(t.advRecv || t.advance_received || 0),
    advPend: Number(t.advPend || t.advance_pending || 0),
    daysLeft: t.daysLeft ?? t.days_until_checkout,
    br: Number(t.br || t.agreed_rent || t.rent || 0),
    // Base rent in effect today: agreed rent, or the new room's rent once a shift has taken effect.
    currentRent: t.currentRent ?? (t.current_rent != null ? Number(t.current_rent) : null),
    // First-month rent override (monthly rooms). null = auto-calculated.
    // fmVisible: the backend only sends this field to users allowed to see financials.
    fm: t.fm ?? (t.first_month_rent != null ? Number(t.first_month_rent) : null),
    fmVisible: !!t.fmVisible || Object.prototype.hasOwnProperty.call(t, 'first_month_rent'),
    broker: extractText(t.broker || t.broker_name, ''),
    brokerIsStaff: !!(t.brokerIsStaff ?? t.broker_is_staff),
    st: stVal,
    displayStatus: extractText(t.displayStatus || t.display_status || stVal, stVal),
    term: termVal
  };
};

// Converts the frontend's shorthand tenant form-state into the field
// names the Django TenantWriteSerializer actually expects.
export const denormalizeTenant = (f) => {
  const payload = {
    room: (f.room && typeof f.room === 'object') ? f.room.id : (f.room ?? f.roomId),
    full_name: f.name,
    phone: f.ph,
    email: (f.em && f.em !== '—') ? f.em.trim() : '',
    id_type: f.idT,
    id_number: f.idN,
    check_in: f.ci,
    check_out: f.co || null,
    advance_amount: f.adv,
    agreed_rent: f.br,
    broker_name: f.broker || '',
  };

  // First-month rent override: '' / null = auto-calculated. Only sent when the
  // form actually carries the field, so an edit by a user who can't see it never clears it.
  if (f.fm !== undefined) {
    payload.first_month_rent = (f.fm === '' || f.fm === null) ? null : f.fm;
  }

  if (f.docs !== undefined) {
    payload.documents = f.docs;
  }

  if (f.discountSchedule !== undefined) {
    payload.discount_periods = (f.discountSchedule || []).map(d => ({
      from_month: d.fromMonth ?? d.from_month,
      to_month: d.toMonth ?? d.to_month,
      discounted_rent: d.discountedRent ?? d.discounted_rent,
      note: d.note || '',
    }));
  }

  return payload;
};

const extractList = (data) => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.results)) return data.results;
  if (Array.isArray(data.data)) return data.data;
  if (Array.isArray(data.tenants)) return data.tenants;
  return [];
};

export const getTenants = (params) =>
  client.get('/v1/tenants', { params })
    .catch(() => client.get('/tenants', { params }))
    .then(r => extractList(r.data).map(normalizeTenant).filter(Boolean));

export const getTenant = (id) =>
  client.get(`/v1/tenants/${id}`)
    .catch(() => client.get(`/tenants/${id}`))
    .then(r => normalizeTenant(r.data?.data || r.data));

export const createTenant = (data) => {
  const payload = denormalizeTenant(data);
  return client.post('/v1/tenants/', payload)
    .catch(err => {
      // A real validation/permission error (e.g. "The room is occupied by another
      // tenant.") must reach the UI - only fall back when the route itself is missing.
      if (err?.response && err.response.status !== 404) throw err;
      return client.post('/tenants', payload);
    })
    .then(r => normalizeTenant(r.data?.data || r.data));
};

export const updateTenant = (id, data) => {
  const payload = denormalizeTenant(data);
  return client.put(`/v1/tenants/${id}/`, payload)
    .catch(err => {
      if (err?.response && err.response.status !== 404) throw err;
      return client.put(`/tenants/${id}`, payload);
    })
    .then(r => normalizeTenant(r.data?.data || r.data));
};

export const deleteTenant = (id) =>
  client.delete(`/v1/tenants/${id}/`)
    .catch(() => client.delete(`/tenants/${id}`))
    .then(r => r.data);

export const approveTenant = (id) =>
  client.post(`/v1/tenants/${id}/approve/`)
    .catch(err => {
      if (err?.response && err.response.status !== 404) throw err;
      return client.post(`/tenants/${id}/approve`);
    })
    .then(r => r.data);

export const rejectTenant = (id) =>
  client.post(`/v1/tenants/${id}/reject/`)
    .catch(() => client.post(`/tenants/${id}/reject`))
    .then(r => r.data);

export const checkoutTenant = (id) =>
  client.post(`/v1/tenants/${id}/check-out/`)
    .catch(() => client.post(`/tenants/${id}/check-out`))
    .then(r => r.data);

// ─── ROOM SHIFTING ──────────────────────────────────────────────────────────
// Rooms the tenant can move to on `date` (YYYY-MM-DD): same property, same
// rent term (the rent amount may differ), vacant on that date. -> [{ id, number, floor, room_type, rent, rent_term }]
export const getShiftOptions = (id, date) =>
  client.get(`/v1/tenants/${id}/shift-options/`, { params: { date }, rawResponse: true })
    .then(r => r.data?.results || []);

// Moves the tenant to `toRoom` on `shiftDate`. Today/earlier applies now; a
// future date is scheduled and applied automatically on that day. The new
// room's rent applies from that date; `discountSchedule` ({ fromMonth,
// toMonth, discountedRent, note }) is the optional discount on the new rent.
const toApiShiftDiscounts = (discountSchedule) =>
  (discountSchedule || [])
    .filter(d => d.fromMonth && d.toMonth && (
      (d.discountAmount !== '' && d.discountAmount != null) || (d.discountedRent !== '' && d.discountedRent != null)
    ))
    .map(d => (
      // `discountAmount` = AED taken OFF the new room's rent per month; the backend works out the
      // rent charged from the room's real rent. `discountedRent` (rent charged) is the fallback.
      d.discountAmount !== '' && d.discountAmount != null
        ? { from_month: d.fromMonth, to_month: d.toMonth, discount_amount: d.discountAmount, note: d.note || '' }
        : { from_month: d.fromMonth, to_month: d.toMonth, discounted_rent: d.discountedRent, note: d.note || '' }
    ));

export const shiftTenantRoom = (id, { toRoom, shiftDate, discountSchedule }) =>
  client.post(`/v1/tenants/${id}/shift-room/`, {
    to_room: toRoom,
    shift_date: shiftDate,
    discount_periods: toApiShiftDiscounts(discountSchedule),
  })
    .then(r => normalizeTenant(r.data?.data || r.data));

// Read-only "rent after the shift": current vs new rent and the upcoming
// invoice amounts, from the same billing engine that bills the tenant.
// Staff don't receive currentRent / diff / old amounts (restricted figures).
export const previewShift = (id, { toRoom, shiftDate, discountSchedule }) =>
  client.post(`/v1/tenants/${id}/shift-preview/`, {
    to_room: toRoom,
    shift_date: shiftDate,
    discount_periods: toApiShiftDiscounts(discountSchedule),
  }).then(r => {
    const d = r.data?.data || r.data || {};
    const num = v => (v == null ? null : Number(v));
    return {
      term: d.rent_term,
      currentRent: num(d.current_rent),
      newRent: num(d.new_rent),
      diff: num(d.difference),
      effectiveFrom: d.effective_from,
      hasMore: !!d.has_more,
      periods: (d.periods || []).map(p => ({
        label: p.label,
        start: p.period_start,
        due: p.due_date,
        oldAmt: num(p.old_amount),
        amt: num(p.amount),
        discounted: !!p.discounted,
        prorated: !!p.prorated,
      })),
    };
  });

export const cancelTenantShift = (id) =>
  client.post(`/v1/tenants/${id}/cancel-shift/`)
    .then(r => normalizeTenant(r.data?.data || r.data));

// Blocks this tenant's phone number from any future booking (super_admin
// only). `reason` is optional and shown back on the blacklist badge.
export const blacklistTenant = (id, reason) =>
  client.post(`/v1/tenants/${id}/blacklist/`, { reason: reason || '' })
    .catch(() => client.post(`/tenants/${id}/blacklist`, { reason: reason || '' }))
    .then(r => normalizeTenant(r.data?.data || r.data));

export const unblacklistTenant = (id) =>
  client.post(`/v1/tenants/${id}/unblacklist/`)
    .catch(() => client.post(`/tenants/${id}/unblacklist`))
    .then(r => normalizeTenant(r.data?.data || r.data));

// Typeahead lookup for "select an existing tenant" in the booking forms.
// Returns [{ id, full_name, phone, email, id_type, id_number, stay_count }].
export const searchTenantProfiles = (q) => {
  if (!q || q.trim().length < 2) return Promise.resolve([]);
  return client.get('/v1/tenants/search-profiles/', { params: { q } })
    .catch(() => client.get('/tenants/search-profiles', { params: { q } }))
    .then(r => extractList(r.data));
};

export const checkEmiratesId = (idN) =>
  client.get('/v1/tenants/check-emirates-id/', { params: { idN } })
    .catch(() => client.get('/tenants/check-emirates-id', { params: { idN } }))
    .then(r => r.data);

export const getVacatingTenants = ({ days, propId, ...rest } = {}) => {
  const params = { ...rest };
  if (days !== undefined) params.within_days = days;
  if (propId !== undefined && propId !== 'all') params.property = propId;

  return client.get('/v1/tenants/to-be-vacated/', { params })
    .catch(() => client.get('/tenants/to-be-vacated', { params }))
    .then(r => extractList(r.data).map(normalizeTenant).filter(Boolean));
};

// Stateless preview of the invoice schedule a booking *would* generate -
// powers the "Rent plan preview" on the Bookings review step (user guide
// s8). discountSchedule uses the frontend's { fromMonth, toMonth,
// discountedRent } shape, same as elsewhere; ci/co are 'YYYY-MM-DD'.
export const previewRentPlan = ({ ci, co, agreedRent, discountSchedule, roomId, firstMonthRent }) => {
  const payload = {
    check_in: ci,
    check_out: co || null,
    agreed_rent: agreedRent,
    room: roomId,
    first_month_rent: (firstMonthRent === '' || firstMonthRent === undefined) ? null : firstMonthRent,
    discount_periods: (discountSchedule || []).map(d => ({
      from_month: d.fromMonth ?? d.from_month,
      to_month: d.toMonth ?? d.to_month,
      discounted_rent: d.discountedRent ?? d.discounted_rent,
    })),
  };
  return client.post('/v1/tenants/rent-plan-preview/', payload)
    .catch(() => client.post('/tenants/rent-plan-preview', payload))
    .then(r => {
      const data = r.data?.data || r.data || {};
      const periods = Array.isArray(data.periods) ? data.periods : [];
      const fmRaw = data.first_month || null;
      return {
        firstMonth: fmRaw ? {
          start: fmRaw.period_start,
          end: fmRaw.period_end,
          due: fmRaw.due_date,
          auto: Number(fmRaw.auto_amount ?? 0),
          amt: Number(fmRaw.amount ?? 0),
          isOverride: !!fmRaw.is_override,
          label: fmRaw.label,
          prorated: !!fmRaw.prorated,
          discounted: !!fmRaw.discounted,
        } : null,
        periods: periods.map(p => ({
          start: p.period_start ?? p.periodStart,
          end: p.period_end ?? p.periodEnd,
          due: p.due_date ?? p.dueDate,
          amt: Number(p.amount ?? 0),
          label: p.label,
          discounted: !!p.discounted,
          prorated: !!p.prorated,
        })),
        total: Number(data.total ?? periods.reduce((a, p) => a + Number(p.amount ?? 0), 0)),
      };
    });
};

// ─── HISTORY (past / checked-out tenancies) ─────────────────────────────────
// Server-side paginated + filtered. `rawResponse` stops client.js from
// flattening the DRF envelope, so we keep count / page / total_pages.
// params: { q, property, roomType, checkInFrom, checkInTo, checkOutFrom,
//           checkOutTo, page, pageSize } - empty / 'all' values are dropped.
export const getTenantHistory = ({ q, property, roomType, checkInFrom, checkInTo, checkOutFrom, checkOutTo, page, pageSize } = {}) => {
  const raw = {
    q,
    property,
    room_type: roomType,
    check_in_from: checkInFrom,
    check_in_to: checkInTo,
    check_out_from: checkOutFrom,
    check_out_to: checkOutTo,
    page,
    page_size: pageSize,
  };
  const params = Object.fromEntries(
    Object.entries(raw).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
  );
  return client.get('/v1/tenants/history/', { params, rawResponse: true })
    .then(r => {
      const d = r.data || {};
      return {
        count: d.count ?? 0,
        page: d.page ?? 1,
        pageSize: d.page_size ?? 20,
        totalPages: d.total_pages ?? 1,
        results: (Array.isArray(d.results) ? d.results : []).map(normalizeTenant).filter(Boolean),
      };
    });
};

// Full record for the History modal: the normalised tenant plus the
// super_admin-only ledger / totals / broker commission blocks.
export const getTenantHistoryDetail = (id) =>
  client.get(`/v1/tenants/${id}/history-detail/`)
    .then(r => {
      const d = r.data || {};
      const t = normalizeTenant(d);
      const prop = d.room?.property || null;
      return {
        ...t,
        propertyGroup: prop?.group?.name || '',
        propertyType: prop?.property_type?.name || '',
        payments: (d.payments || []).map(p => ({
          ...p,
          amt: Number(p.amount ?? 0),
          collected: Number(p.collected_amount ?? 0),
          balance: Number(p.balance ?? 0),
          transactions: (p.transactions || []).map(tx => ({ ...tx, amt: Number(tx.amount ?? 0) })),
        })),
        financials: d.financials
          ? { totalBilled: Number(d.financials.total_billed ?? 0), totalCollected: Number(d.financials.total_collected ?? 0) }
          : null,
        brokerCommission: d.broker_commission
          ? {
              rate: Number(d.broker_commission.rate ?? 0),
              commission: Number(d.broker_commission.commission ?? 0),
              paid: Number(d.broker_commission.paid ?? 0),
              balance: Number(d.broker_commission.balance ?? 0),
              payments: (d.broker_commission.payments || []).map(bp => ({ ...bp, amt: Number(bp.amount ?? 0) })),
            }
          : null,
      };
    });
