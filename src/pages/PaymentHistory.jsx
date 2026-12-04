import { useState, useEffect, useCallback, useRef } from 'react';
import { Search, Receipt, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { AED, fmt } from '../utils/helpers.js';
import { Spinner, ErrorMsg, EmptyState } from '../components/UI.jsx';
import PaymentHistoryDetailModal from '../modals/PaymentHistoryDetailModal.jsx';
import * as api from '../api/index.js';

const PAGE_SIZES = [20, 50, 100];

const blankFilters = (user) => ({
  q: '',
  property: user?.prop || 'all',
  type: 'all',
  method: 'all',
  dueFrom: '',
  dueTo: '',
});

const dateInput = { ...s.inp, width: 140, padding: '6px 10px' };
const labelStyle = { fontSize: 10, color: T.muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 };

// One line per customer (matched across stays by phone number) who has at
// least one rent/advance invoice with a full or partial payment matching the filters below.
// Click a row to see everything for that customer - every invoice (rent,
// advance) and every advance return - in the detail modal. Broker
// commission is never shown here; it isn't money paid by/to the customer.
export default function PaymentHistory({ properties = [], user, meta }) {
  const typeOptions = [
    { id: 'all', label: 'All Types' },
    ...(meta?.receivableTypes || [
      { id: 'rent', label: 'Rent' },
      { id: 'advance', label: 'Advance' },
    ]),
  ];
  const methodOptions = [
    { id: 'all', label: 'All Methods' },
    ...(meta?.paymentMethods || [
      { id: 'cash', label: 'Cash' },
      { id: 'bank', label: 'Bank' },
    ]),
  ];

  const [filters, setFilters] = useState(() => blankFilters(user));
  // The search box updates instantly; `filters.q` follows after a short
  // pause so we don't fire a request on every keystroke.
  const [qInput, setQInput] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);

  const [data, setData] = useState({ count: 0, totalPages: 1, results: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);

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
      const res = await api.getPaymentHistory({ ...filters, page, pageSize });
      if (id === reqId.current) setData(res);
    } catch (err) {
      if (id === reqId.current) setError(err?.response?.data?.message || 'Unable to load payment history.');
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [filters, page, pageSize]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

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
    filters.type !== 'all' ||
    filters.method !== 'all' ||
    !!(filters.dueFrom || filters.dueTo);

  const first = data.count === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, data.count);

  const columns = ['Customer', 'Property', 'Invoices', 'Cash', 'Bank', 'Total Paid', 'Last Payment'];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Payment History</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: '4px 0 0' }}>
            {data.count} customer{data.count === 1 ? '' : 's'}{hasFilters ? ' match the filters' : ' with a payment'}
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
              placeholder="Tenant name…"
              value={qInput}
              onChange={e => setQInput(e.target.value)}
              style={{ background: 'none', border: 'none', outline: 'none', color: T.txt, fontSize: 13, width: 180 }}
            />
          </div>
        </div>

        <div>
          <div style={labelStyle}>Type</div>
          <select style={{ ...s.sel, width: 140 }} value={filters.type} onChange={e => setFilter('type', e.target.value)}>
            {typeOptions.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>

        <div>
          <div style={labelStyle}>Method</div>
          <select style={{ ...s.sel, width: 130 }} value={filters.method} onChange={e => setFilter('method', e.target.value)}>
            {methodOptions.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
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
          <div style={labelStyle}>Due Date</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="date" style={dateInput} value={filters.dueFrom} max={filters.dueTo || undefined} onChange={e => setFilter('dueFrom', e.target.value)} aria-label="Due date from"/>
            <span style={{ fontSize: 11, color: T.muted }}>to</span>
            <input type="date" style={dateInput} value={filters.dueTo} min={filters.dueFrom || undefined} onChange={e => setFilter('dueTo', e.target.value)} aria-label="Due date to"/>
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
          icon={Receipt}
          msg="No payments found."
          sub={hasFilters ? 'No payments match the current filters.' : 'Customers appear here once a payment (full or partial) is recorded and approved.'}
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
                {data.results.map(row => (
                  <tr
                    key={row.id}
                    onClick={() => setSelected(row)}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(25,103,253,0.05)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <td style={s.td}>
                      <div style={{ fontWeight: 600 }}>{row.name}</div>
                      <div style={{ fontSize: 10, color: T.muted }}>{row.phone}</div>
                    </td>
                    <td style={{ ...s.td, fontSize: 12 }}>
                      {row.properties.length === 0 ? '—' : row.properties.length === 1 ? row.properties[0] : `${row.properties.length} properties`}
                    </td>
                    <td style={{ ...s.td, fontSize: 12 }}>{row.invoiceCount}</td>
                    <td style={{ ...s.td, fontSize: 12, color: T.g }}>{row.cashTotal > 0 ? AED(row.cashTotal) : '—'}</td>
                    <td style={{ ...s.td, fontSize: 12, color: T.b }}>{row.bankTotal > 0 ? AED(row.bankTotal) : '—'}</td>
                    <td style={{ ...s.td, fontWeight: 700, fontSize: 13 }}>{AED(row.totalPaid)}</td>
                    <td style={{ ...s.td, fontSize: 12 }}>{fmt(row.lastPaymentDate)}</td>
                  </tr>
                ))}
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
        <PaymentHistoryDetailModal row={selected} user={user} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
