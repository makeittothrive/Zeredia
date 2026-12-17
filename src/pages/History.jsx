import { useState, useEffect, useCallback, useRef } from 'react';
import { Search, History as HistoryIcon, ChevronLeft, ChevronRight, X, Ban } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { AED, fmt, fmtStay } from '../utils/helpers.js';
import { Badge, RD, Spinner, ErrorMsg, EmptyState, BlacklistBadge, BlacklistDialog } from '../components/UI.jsx';
import TenantHistoryModal from '../modals/TenantHistoryModal.jsx';
import * as api from '../api/index.js';
import { can } from '../utils/permissions.js';

const PAGE_SIZES = [20, 50, 100];

const blankFilters = (user) => ({
  q: '',
  property: user?.prop || 'all',
  roomType: 'all',
  checkInFrom: '',
  checkInTo: '',
  checkOutFrom: '',
  checkOutTo: '',
});

const dateInput = { ...s.inp, width: 140, padding: '6px 10px' };
const labelStyle = { fontSize: 10, color: T.muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 };

// Every past (checked-out) stay. A tenant who is staying now but stayed and
// left before shows up here for the earlier stay only - their current stay is
// a separate record and stays on Tenants / Bookings.
export default function History({ properties = [], user, meta }) {
  const canFin = can(user, 'tenant_financials.view'); // ID search + money columns
  const canBlacklist = can(user, 'tenants.blacklist');
  const roomTypes = meta?.roomTypes || [];

  const [filters, setFilters] = useState(() => blankFilters(user));
  // The search box updates instantly; `filters.q` follows after a short pause
  // so we don't fire a request on every keystroke.
  const [qInput, setQInput] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);

  const [data, setData] = useState({ count: 0, totalPages: 1, results: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);

  // Blacklist confirm dialog: { tenant, mode: 'blacklist' | 'unblacklist' }
  const [blDialog, setBlDialog] = useState(null);
  const [blLoading, setBlLoading] = useState(false);
  const [blError, setBlError] = useState(null);

  const reqId = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters(f => (f.q === qInput ? f : { ...f, q: qInput }));
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [qInput]);

  const fetchHistory = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getTenantHistory({ ...filters, page, pageSize });
      if (id === reqId.current) setData(res);
    } catch (err) {
      if (id === reqId.current) setError(err?.response?.data?.message || 'Unable to load tenant history.');
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [filters, page, pageSize]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const patchProfile = (tenantId, patch) => {
    setData(d => ({
      ...d,
      results: d.results.map(t =>
        t.id === tenantId ? { ...t, profile: t.profile ? { ...t.profile, ...patch } : t.profile } : t
      ),
    }));
  };

  const confirmBlacklist = async (reason) => {
    if (!blDialog) return;
    const { tenant, mode } = blDialog;
    setBlLoading(true);
    setBlError(null);
    try {
      if (mode === 'blacklist') {
        await api.blacklistTenant(tenant.id, reason);
        patchProfile(tenant.id, { is_blacklisted: true, blacklisted_reason: reason || '' });
      } else {
        await api.unblacklistTenant(tenant.id);
        patchProfile(tenant.id, { is_blacklisted: false, blacklisted_reason: '' });
      }
      setBlDialog(null);
    } catch (err) {
      setBlError(err?.response?.data?.message || `Unable to ${mode === 'blacklist' ? 'blacklist' : 'unblacklist'} this tenant.`);
    } finally {
      setBlLoading(false);
    }
  };

  const setFilter = (key, value) => {
    setFilters(f => ({ ...f, [key]: value }));
    setPage(1);
  };

  const clearFilters = () => {
    setQInput('');
    setFilters(blankFilters(user));
    setPage(1);
  };

  const hasFilters =
    !!filters.q ||
    (!user?.prop && filters.property !== 'all') ||
    filters.roomType !== 'all' ||
    !!(filters.checkInFrom || filters.checkInTo || filters.checkOutFrom || filters.checkOutTo);

  const first = data.count === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, data.count);

  const columns = ['Tenant', 'Mobile', 'Property / Room', 'Check-In', 'Check-Out', 'Stay', 'Agreed Rent', 'Advance', 'Advance Return', 'Broker', 'Outstanding', 'Status', ...(canBlacklist ? ['Actions'] : [])];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>History</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: '4px 0 0' }}>
            {data.count} past stay{data.count === 1 ? '' : 's'}{hasFilters ? ' match the filters' : ' · checked-out tenants'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div style={{ ...s.card, padding: 14, marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <div style={labelStyle}>Search</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#F9FAFB', border: `1px solid ${T.bdr}`, borderRadius: 8, padding: '6px 12px' }}>
            <Search size={13} color={T.muted}/>
            <input
              placeholder={canFin ? 'Name, phone, room, ID, broker…' : 'Name, phone, room, broker…'}
              value={qInput}
              onChange={e => setQInput(e.target.value)}
              style={{ background: 'none', border: 'none', outline: 'none', color: T.txt, fontSize: 13, width: 200 }}
            />
          </div>
        </div>

        {!user?.prop && (
          <div>
            <div style={labelStyle}>Property</div>
            <select style={{ ...s.sel, width: 170 }} value={filters.property} onChange={e => setFilter('property', e.target.value)}>
              <option value="all">All Properties</option>
              {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}

        <div>
          <div style={labelStyle}>Room Type</div>
          <select style={{ ...s.sel, width: 150 }} value={filters.roomType} onChange={e => setFilter('roomType', e.target.value)}>
            <option value="all">All Types</option>
            {roomTypes.map(t => <option key={t.id || t} value={t.id || t}>{t.label || t.name || t}</option>)}
          </select>
        </div>

        <div>
          <div style={labelStyle}>Check-In</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="date" style={dateInput} value={filters.checkInFrom} max={filters.checkInTo || undefined} onChange={e => setFilter('checkInFrom', e.target.value)} aria-label="Check-in from"/>
            <span style={{ fontSize: 11, color: T.muted }}>to</span>
            <input type="date" style={dateInput} value={filters.checkInTo} min={filters.checkInFrom || undefined} onChange={e => setFilter('checkInTo', e.target.value)} aria-label="Check-in to"/>
          </div>
        </div>

        <div>
          <div style={labelStyle}>Check-Out</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="date" style={dateInput} value={filters.checkOutFrom} max={filters.checkOutTo || undefined} onChange={e => setFilter('checkOutFrom', e.target.value)} aria-label="Check-out from"/>
            <span style={{ fontSize: 11, color: T.muted }}>to</span>
            <input type="date" style={dateInput} value={filters.checkOutTo} min={filters.checkOutFrom || undefined} onChange={e => setFilter('checkOutTo', e.target.value)} aria-label="Check-out to"/>
          </div>
        </div>

        {hasFilters && (
          <button
            onClick={clearFilters}
            style={{ ...s.btn, background: `${T.r}15`, color: T.r, padding: '8px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <X size={12}/>Clear
          </button>
        )}
      </div>

      {/* Results */}
      {loading && data.results.length === 0 && <Spinner />}
      {!loading && error && <ErrorMsg msg={error} onRetry={fetchHistory} />}
      {!loading && !error && data.results.length === 0 && (
        <EmptyState
          icon={HistoryIcon}
          msg="No past stays found."
          sub={hasFilters ? 'No checked-out stays match the current filters.' : 'Tenants appear here once they have been checked out.'}
        />
      )}

      {!error && data.results.length > 0 && (
        <div style={{ ...s.card, opacity: loading ? 0.6 : 1, transition: 'opacity 0.15s' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={s.tbl}>
              <thead>
                <tr>{columns.map(h => <th key={h} style={s.th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {data.results.map(t => {
                  const out = t.outstanding || { balance: 0, count: 0 };
                  const owed = Number(out.balance || 0);
                  return (
                    <tr
                      key={t.id}
                      onClick={() => setSelected(t)}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(25,103,253,0.05)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={s.td}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ fontWeight: 600 }}>{t.name}</div>
                          {t.profile?.is_blacklisted && <BlacklistBadge/>}
                        </div>
                        {t.profile?.is_blacklisted && t.profile?.blacklisted_reason && (
                          <div style={{ fontSize: 10, color: T.r, fontStyle: 'italic', marginTop: 2, maxWidth: 180 }}>
                            {t.profile.blacklisted_reason}
                          </div>
                        )}
                      </td>
                      <td style={{ ...s.td, fontSize: 12, whiteSpace: 'nowrap' }}>{t.ph || '—'}</td>
                      <td style={s.td}>
                        <div style={{ fontSize: 12, fontWeight: 500 }}>{t.propertyName || '—'}</div>
                        <div style={{ fontSize: 11, color: T.muted }}>Rm {t.roomNo} &middot; {t.roomType}</div>
                      </td>
                      <td style={{ ...s.td, fontSize: 12 }}>{fmt(t.ci)}</td>
                      <td style={{ ...s.td, fontSize: 12 }}>
                        {t.co ? fmt(t.co) : (
                          <span
                            title="No check-out date was entered - showing the day this tenant was checked out in the system."
                            style={{ color: T.muted, fontStyle: 'italic' }}
                          >
                            {fmt(t.left_on)}
                          </span>
                        )}
                      </td>
                      <td style={{ ...s.td, fontSize: 12 }}>{fmtStay(t.stay_days)}</td>
                      <td style={{ ...s.td, fontWeight: 700, fontSize: 13 }}>{canFin ? AED(t.br) : <RD/>}</td>
                      <td style={{ ...s.td, fontWeight: 700, color: T.gold, fontSize: 13 }}>{canFin ? AED(t.advRecv) : <RD/>}</td>
                      <td style={{ ...s.td, fontWeight: 700, fontSize: 13, color: t.advRet > 0 ? T.r : T.muted }}>
                        {canFin ? (t.advRet > 0 ? AED(t.advRet) : '—') : <RD/>}
                      </td>
                      <td style={{ ...s.td, fontSize: 11, color: t.broker ? T.dim : T.muted }}>{t.broker || '—'}</td>
                      <td style={s.td}>
                        {canFin ? (
                          owed > 0
                            ? <span style={{ ...s.pill, background: `${T.r}22`, color: T.r }}>{AED(owed)}</span>
                            : <span style={{ fontSize: 12, color: T.muted }}>Nil</span>
                        ) : <RD/>}
                      </td>
                      <td style={s.td}><Badge v="checked_out"/></td>
                      {canBlacklist && (
                        <td style={s.td}>
                          {t.profile?.is_blacklisted ? (
                            <button
                              onClick={e => { e.stopPropagation(); setBlError(null); setBlDialog({ tenant: t, mode: 'unblacklist' }); }}
                              style={{ ...s.btn, background: 'rgba(0,0,0,0.06)', color: T.muted, padding: '5px 9px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              <Ban size={11}/>Unblacklist
                            </button>
                          ) : (
                            <button
                              onClick={e => { e.stopPropagation(); setBlError(null); setBlDialog({ tenant: t, mode: 'blacklist' }); }}
                              style={{ ...s.btn, background: `${T.r}18`, color: T.r, padding: '5px 9px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              <Ban size={11}/>Blacklist
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, flexWrap: 'wrap', gap: 10 }}>
            <span style={{ fontSize: 12, color: T.muted }}>
              Showing {first}–{last} of {data.count}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <select
                style={{ ...s.sel, padding: '5px 8px', fontSize: 12 }}
                value={pageSize}
                onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
                aria-label="Rows per page"
              >
                {PAGE_SIZES.map(n => <option key={n} value={n}>{n} / page</option>)}
              </select>
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                style={{ ...s.btn, background: 'rgba(0,0,0,0.06)', color: T.txt, padding: '5px 8px', display: 'inline-flex', opacity: page <= 1 ? 0.4 : 1 }}
                aria-label="Previous page"
              >
                <ChevronLeft size={14}/>
              </button>
              <span style={{ fontSize: 12, color: T.muted }}>Page {page} of {data.totalPages}</span>
              <button
                onClick={() => setPage(p => Math.min(data.totalPages, p + 1))}
                disabled={page >= data.totalPages || loading}
                style={{ ...s.btn, background: 'rgba(0,0,0,0.06)', color: T.txt, padding: '5px 8px', display: 'inline-flex', opacity: page >= data.totalPages ? 0.4 : 1 }}
                aria-label="Next page"
              >
                <ChevronRight size={14}/>
              </button>
            </div>
          </div>
        </div>
      )}

      {selected && (
        <TenantHistoryModal tenant={selected} user={user} meta={meta} onClose={() => setSelected(null)} />
      )}

      <BlacklistDialog
        tenant={blDialog?.tenant}
        mode={blDialog?.mode}
        loading={blLoading}
        error={blError}
        onCancel={() => { setBlDialog(null); setBlError(null); }}
        onConfirm={confirmBlacklist}
      />
    </div>
  );
}
