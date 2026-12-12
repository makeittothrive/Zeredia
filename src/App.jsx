import { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Bell, Menu } from 'lucide-react';
import { T, s } from './utils/theme.js';
import { AED, fmt, fmtMon, userDisplayName, userInitials } from './utils/helpers.js';
import { DEFAULT_META } from './utils/metaDefaults.js';
import { Mo, Badge, MethodTag, ErrorBoundary } from './components/UI.jsx';
import Sidebar from './components/Sidebar.jsx';
import LoadingScreen from './components/LoadingScreen.jsx';
import Login from './pages/Login.jsx';
import {
  RecordPaymentModal, RecordByRoomModal, RecordTenantRentModal, AddCustomIncomeModal,
  AddExpenseModal, RecordBrokerPaymentModal, BrokerSettingsModal, AddRoomModal,
  AddTenantModal, RoomDetailModal, EditPropertyModal, AddPropertyModal,
  EditRoomModal, EditTenantModal, ShiftRoomModal
} from './modals/index.jsx';
import * as api from './api/index.js';
import { PAGES, can, isSuperAdmin, firstAllowedPath, canLoadResource } from './utils/permissions.js';

// ─── LAZY LOADED ROUTE MODULES (CODE SPLITTING) ─────────────────────────────
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Properties = lazy(() => import('./pages/Properties.jsx'));
const Rooms = lazy(() => import('./pages/Rooms.jsx'));
const Tenants = lazy(() => import('./pages/Tenants.jsx'));
const Bookings = lazy(() => import('./pages/Bookings.jsx'));
const ToBeVacated = lazy(() => import('./pages/ToBeVacated.jsx'));
const HistoryPage = lazy(() => import('./pages/History.jsx'));
const Receivables = lazy(() => import('./pages/Receivables.jsx'));
const PaymentHistory = lazy(() => import('./pages/PaymentHistory.jsx'));
const Reconciliation = lazy(() => import('./pages/Reconciliation.jsx'));
const BadDebt = lazy(() => import('./pages/BadDebt.jsx'));
const Expenses = lazy(() => import('./pages/Expenses.jsx'));
const Reports = lazy(() => import('./pages/Reports.jsx'));
const Brokers = lazy(() => import('./pages/Brokers.jsx'));
const Approvals = lazy(() => import('./pages/Approvals.jsx'));
const Staff = lazy(() => import('./pages/Staff.jsx'));
const Permissions = lazy(() => import('./pages/Permissions.jsx'));

// ─── DATA BOUNDARY: LOADS ONLY NECESSARY RESOURCES FOR A ROUTE ─────────────
function DataBoundary({ required = [], refresh = [], loadedKeys, loadResources, name, children }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // STALE-WHILE-REVALIDATE: this component mounts every time the user
  // navigates to the route, so this is the moment to re-fetch anything that
  // may have changed while they were on another page (e.g. a broker created
  // on the Brokers page). Keys already in memory are re-fetched silently in
  // the background - no spinner, the page renders instantly with the cached
  // data and updates itself when the fresh data lands. Keys not loaded yet
  // are handled by the normal loading effect below.
  const keysRef = useRef({ required, refresh });
  keysRef.current = { required, refresh };
  useEffect(() => {
    const { required: req, refresh: extra } = keysRef.current;
    const keys = [...new Set([...req, ...extra])];
    const alreadyLoaded = keys.filter(k => loadedKeys.has(k));
    if (alreadyLoaded.length) loadResources(alreadyLoaded, true).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const missing = required.filter(k => !loadedKeys.has(k));
  // Callers pass a fresh array every render; compare by content so the load effect doesn't re-run each render.
  const requiredKey = required.join(',');

  useEffect(() => {
    let isMounted = true;
    if (missing.length > 0) {
      setLoading(true);
      setError(null);
      loadResources(required)
        .catch(err => {
          if (isMounted) setError(err?.message || `Unable to load data for ${name}.`);
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });
    }
    return () => { isMounted = false; };
  }, [requiredKey, missing.length, loadResources, name]);

  if (missing.length > 0 && loading) {
    return <LoadingScreen mode="page" message={`Loading ${name || 'module'} data...`} />;
  }

  if (error && missing.length > 0) {
    return (
      <div style={{ ...s.card, textAlign: "center", padding: 30 }}>
        <div style={{ color: T.r, fontWeight: 600, marginBottom: 8 }}>{error}</div>
        <button
          onClick={() => loadResources(required, true)}
          style={{ ...s.btn, background: `${T.gold}22`, color: T.gold, padding: "6px 14px", fontSize: 12 }}
        >
          Retry
        </button>
      </div>
    );
  }

  return children;
}

// ─── ROUTE GUARD ────────────────────────────────────────────────────────────
// Sends a user away from any page their designation has no "view" permission
// for (e.g. someone typing /tenants into the address bar). The backend
// enforces the same rules; this just keeps the UI consistent.
function RouteGuard({ user, children }) {
  const { pathname } = useLocation();
  const seg = '/' + (pathname.split('/')[1] || '');
  const home = firstAllowedPath(user) || (isSuperAdmin(user) ? '/dashboard' : null);

  if (!home) {
    return (
      <div style={{ ...s.card, textAlign: 'center', padding: 40 }}>
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>No access yet</div>
        <div style={{ fontSize: 13, color: T.muted }}>
          Your account has no pages enabled. Please ask a super admin to grant access.
        </div>
      </div>
    );
  }

  const entry = PAGES.find(p => p.path === seg);
  let allowed = true;
  if (entry) allowed = can(user, entry.perm);
  else if (['/staff', '/approvals', '/permissions'].includes(seg)) allowed = isSuperAdmin(user);

  return allowed ? children : <Navigate to={home} replace />;
}

// Invoice status as the ACCOUNTS see it: only admin-approved money counts, so a
// bank payment awaiting approval leaves the invoice Pending/Partial (same rule
// as the Payment History page). `py` is a normalized payment from api/payments.js.
const accountsStatus = (py) => {
  const balance = py.approvedBalance ?? py.balance ?? 0;
  if (balance <= 0) return "paid";
  if ((py.approvedCollected ?? 0) > 0) return "partial";
  const today = new Date();
  const todayISO = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return py.due && py.due < todayISO ? "overdue" : "pending";
};

export default function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('zeredia_user')); } catch { return null; }
  });
  const [page, setPage] = useState('dashboard');
  // Latest user for callbacks that are memoised with empty deps (loadResources).
  const userRef = useRef(user);
  userRef.current = user;
  const [navOpen, setNavOpen] = useState(false); // mobile slide-out menu
  const [modal, setModal] = useState(null);
  const [mData, setMData] = useState(null);
  const [bootLoading, setBootLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  // Metadata for dropdown options and defaults
  const [meta, setMeta] = useState(DEFAULT_META);
  const [properties, setProperties] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [tens, setTens] = useState([]);
  const [pays, setPays] = useState([]);
  const [exps, setExps] = useState([]);
  const [customIncome, setCustomIncome] = useState([]);
  const [brokerPayments, setBrokerPayments] = useState([]);
  const [staff, setStaff] = useState([]);

  // Track loaded resource keys to avoid refetching already fetched data
  const [loadedKeys, setLoadedKeys] = useState(() => new Set());
  const loadedKeysRef = useRef(loadedKeys);

  useEffect(() => {
    loadedKeysRef.current = loadedKeys;
  }, [loadedKeys]);

  // In-flight promise tracker to eliminate duplicate concurrent requests
  const inFlightRef = useRef(new Map());

  // The "bill through" date chosen on the Receivables page (its "to" date).
  // Every payments re-fetch must send it too: the backend rebuilds each open
  // tenant's unpaid rent schedule up to that date on every list read, so a
  // re-fetch WITHOUT it (opening a record-payment modal, or the refresh after
  // recording one) deletes the future months the user is about to pay and
  // their ids stop existing -> "No Payment matches the given query".
  const billThroughRef = useRef(null);

  // Single payments loader. Every payments read makes the backend re-sync rent invoices and the
  // client then walks every page, so overlapping reads are very expensive and can overwrite each
  // other. This (1) shares one in-flight request per bill_through value, and (2) only lets the
  // newest request update `pays` (a slower, older response is dropped).
  const paySeqRef = useRef(0);
  const payFlightRef = useRef({ key: null, promise: null });
  const [payError, setPayError] = useState(null);
  const fetchPayments = useCallback((through) => {
    const key = through || '';
    const cur = payFlightRef.current;
    if (cur.promise && cur.key === key) return cur.promise;
    const seq = ++paySeqRef.current;
    const params = { page_size: 1000, ...(through ? { bill_through: through } : {}) };
    const p = api.getPayments(params)
      .then(val => {
        if (seq === paySeqRef.current) { setPays(val || []); setPayError(null); }
        return val || [];
      })
      .catch(err => {
        if (seq === paySeqRef.current) setPayError('Could not load receivables. Please retry.');
        throw err;
      })
      .finally(() => {
        if (payFlightRef.current.promise === p) payFlightRef.current = { key: null, promise: null };
      });
    payFlightRef.current = { key, promise: p };
    return p;
  }, []);

  // ─── ON-DEMAND RESOURCE LOADER ─────────────────────────────────────────────
  const loadResources = useCallback(async (keys, force = false) => {
    // Skip anything this user's designation can't read - it would only 403.
    const keysToFetch = keys.filter(k => (force || !loadedKeysRef.current.has(k)) && canLoadResource(userRef.current, k));
    if (keysToFetch.length === 0) return;

    const promises = keysToFetch.map(async (key) => {
      if (inFlightRef.current.has(key)) {
        return inFlightRef.current.get(key);
      }

      const p = (async () => {
        try {
          if (key === 'meta') {
            const val = await api.getMeta();
            if (val) {
              // expenseCategories/customIncomeCategories come back from
              // ExpenseCategorySerializer as {id, name, ...} - every
              // dropdown in the app reads `.label`, so without this they
              // silently fall back to showing the raw category id.
              const withLabel = (list) => (list || []).map(c => ({ ...c, label: c.label ?? c.name }));
              setMeta(prev => ({
                ...prev,
                ...val,
                expenseCategories: withLabel(val.expenseCategories),
                customIncomeCategories: withLabel(val.customIncomeCategories),
              }));
            }
          } else if (key === 'properties') {
            const val = await api.getProperties();
            setProperties(val || []);
          } else if (key === 'rooms') {
            const val = await api.getRooms();
            setRooms(val || []);
          } else if (key === 'tenants') {
            const val = await api.getTenants();
            setTens(val || []);
          } else if (key === 'payments') {
            await fetchPayments(billThroughRef.current);
          } else if (key === 'expenses') {
            const val = await api.getExpenses();
            setExps(val || []);
          } else if (key === 'customIncome') {
            const val = await api.getCustomIncome();
            setCustomIncome(val || []);
          } else if (key === 'brokerPayments') {
            const val = await api.getBrokerPayments();
            setBrokerPayments(val || []);
          } else if (key === 'staff') {
            const val = await api.getStaff();
            setStaff(val || []);
          }
          setLoadedKeys(prev => new Set(prev).add(key));
        } catch (err) {
          console.error(`Failed to load ${key}:`, err);
          throw err;
        } finally {
          inFlightRef.current.delete(key);
        }
      })();

      inFlightRef.current.set(key, p);
      return p;
    });

    await Promise.allSettled(promises);
  }, []);

  // Modal helper ensures required resources for modals are loaded
  const setMod = (m, d = null) => {
    setModal(m);
    setMData(d);
    setActionError(null);
    if (!m) return;
    // force=true: always re-fetch when a modal opens, so dropdowns/typeaheads
    // never show data from before something was created on another page.
    // Data already in memory is shown immediately and swapped in silently.
    if (m === 'addProperty' || m === 'editProperty') {
      loadResources(['meta', 'properties'], true);
    } else if (m === 'tenantDetail') {
      // Payment History inside the modal reads `pays`, which is otherwise only
      // loaded by Receivables / room modals - so load it here too.
      loadResources(['meta', 'rooms', 'tenants', 'payments'], true);
    } else if (m === 'addTenant' || m === 'editTenant' || m === 'shiftRoom') {
      loadResources(['meta', 'rooms', 'tenants'], true);
    } else if (m === 'recordByRoom' || m === 'recordPayment' || m === 'recordTenantRent') {
      // 'payments' is NOT re-fetched here: the page already has the rows, handleRecordPayment retries
      // on a 404, and each extra payments read re-syncs the schedule and invalidates ids.
      // Load payments only if they were never loaded (e.g. modal opened from another page).
      loadResources(loadedKeysRef.current.has('payments') ? ['rooms', 'tenants'] : ['rooms', 'tenants', 'payments'], true);
    } else if (m === 'addExpense') {
      loadResources(['meta', 'rooms', 'tenants', 'expenses'], true);
    } else if (m === 'addCustomIncome') {
      loadResources(['meta', 'customIncome'], true);
    } else if (m === 'addRoom' || m === 'editRoom' || m === 'roomDetail') {
      loadResources(['meta', 'rooms', 'tenants', 'payments'], true);
    } else if (m === 'recordBrokerPayment') {
      loadResources(['meta', 'brokerPayments'], true);
    }
  };

  // Initial boot: load ONLY essential core parameters ('meta', 'properties', 'rooms')
  useEffect(() => {
    let isMounted = true;
    if (user) {
      setBootLoading(true);
      loadResources(['meta', 'properties', 'rooms'])
        .catch(() => {
          if (isMounted) {
            setError(`Backend not connected yet. Waiting for server connection at ${import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/'}`);
          }
        })
        .finally(() => {
          if (isMounted) setBootLoading(false);
        });
    } else {
      setBootLoading(false);
    }

    const onLogout = () => {
      setUser(null);
      setPage('dashboard');
      navigate('/dashboard', { replace: true });
    };
    window.addEventListener('zeredia_logout', onLogout);
    return () => {
      isMounted = false;
      window.removeEventListener('zeredia_logout', onLogout);
    };
  }, [user, loadResources, navigate]);

  // Permissions can change while someone is logged in (a super admin edits the
  // Staff designation), and the user object is cached in localStorage - so
  // re-read the profile on load to pick up the current permission list.
  useEffect(() => {
    if (!user?.id) return undefined;
    let cancelled = false;
    api.getMe()
      .then(fresh => {
        if (cancelled || !fresh) return;
        const merged = { ...user, ...fresh, prop: user.prop };
        const changed =
          JSON.stringify(fresh.permissions) !== JSON.stringify(user.permissions) ||
          fresh.role !== user.role;
        if (changed) {
          localStorage.setItem('zeredia_user', JSON.stringify(merged));
          setUser(merged);
        }
      })
      .catch(() => { /* offline / expired: the interceptor handles auth errors */ });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleLogin = (u) => {
    setUser(u);
    setPage('dashboard');
    navigate('/dashboard', { replace: true });
    loadResources(['meta', 'properties', 'rooms']);
  };

  const handleLogout = async () => {
    try { await api.logout(); } catch { /* ignore */ }
    localStorage.removeItem('zeredia_token');
    localStorage.removeItem('zeredia_refresh');
    localStorage.removeItem('zeredia_user');
    setUser(null);
    setPage('dashboard');
    navigate('/dashboard', { replace: true });
    setLoadedKeys(new Set());
    setProperties([]); setRooms([]); setTens([]);
    setPays([]); setExps([]); setCustomIncome([]); setBrokerPayments([]); setStaff([]);
  };

  // ─── TARGETED BACKEND MUTATION HANDLERS (REFRESHES ONLY AFFECTED DATA) ─────
  // Extends the open-ended-tenant rent schedule out to `dateStr` (an ISO
  // "YYYY-MM-DD") instead of only up through today, so filtering the
  // Receivables page to a future date shows every full month due by then -
  // even a month that hasn't finished yet in real time - and lets the user
  // record payment against it in advance. This is a full re-fetch (like the
  // normal payments load), not a merge: the backend regenerates every
  // currently-unpaid rent period's row on a list read (new ids included),
  // so anything short of a full replace here would leave stale, no-longer-
  // existing ids sitting in `pays` alongside the fresh ones.
  const handleSyncPaymentsThrough = async (dateStr) => {
    if (!dateStr) return;
    billThroughRef.current = dateStr;
    try {
      // Every payments read makes the backend (re)sync rent invoices. Wait for
      // a payments load that is already running instead of racing it.
      const running = payFlightRef.current;
      if (running.promise && running.key !== dateStr) { try { await running.promise; } catch { /* ignore - we re-fetch below */ } }
      await fetchPayments(dateStr);
    } catch (err) {
      console.error('Failed to extend rent schedule:', err);
    }
  };

  // Every payments list read makes the backend delete and recreate all unpaid
  // rent rows (new ids). A record-payment modal opened from Receivables holds
  // the ids from BEFORE that re-read, so posting to them 404s ("No Payment
  // matches the given query") - which hit upcoming months in particular.
  // Remember what each id stood for (tenant + due date + type) so a 404 can be
  // retried against the freshly created row for the same invoice.
  const payMetaRef = useRef(new Map());
  useEffect(() => {
    pays.forEach(p => payMetaRef.current.set(p.id, { ten: p.ten, due: p.due, type: p.type }));
  }, [pays]);

  // One shared re-fetch, so several invoices recorded together (one 404 each)
  // don't each regenerate the rows again and invalidate each other's new ids.
  const refreshPaymentsOnce = () => fetchPayments(billThroughRef.current);

  const handleRecordPayment = async (payId, tx) => {
    setActionError(null);
    try {
      let id = payId;
      let updated;
      try {
        updated = await api.recordPaymentTransaction(id, tx);
      } catch (err) {
        const was = payMetaRef.current.get(payId);
        if (err?.response?.status !== 404 || !was) throw err;
        const fresh = await refreshPaymentsOnce();
        const match = (fresh || []).find(p => p.ten === was.ten && p.due === was.due && p.type === was.type);
        if (!match) throw err;
        id = match.id;
        updated = await api.recordPaymentTransaction(id, tx);
      }
      if (updated) setPays(prev => prev.map(x => x.id === id ? updated : x));
      // Tenants carry an `outstanding` balance (computed server-side from their
      // payments) that powers the check-out dialog. Re-fetch them too, otherwise
      // the Tenants page keeps the pre-payment balance and blocks check-out with
      // "unpaid invoices" until a full page refresh. Rooms are refreshed as well
      // since their occupancy/dues summary derives from the same payments.
      // The recorded row is already merged into `pays` above, so don't re-download every
      // payment page (that was the heavy request that froze Receivables).
      loadResources(['tenants', 'rooms'], true).catch(() => {});
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to record payment transaction.");
      throw err;
    }
  };

  const handleCreateRoom = async (data) => {
    setActionError(null);
    try {
      const created = await api.createRoom(data);
      if (created) setRooms(prev => [...prev, created]);
      loadResources(['rooms'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to create room.");
      throw err;
    }
  };

  const handleCreateTenant = async (data) => {
    setActionError(null);
    try {
      const created = await api.createTenant(data);
      if (created) setTens(prev => [...prev, created]);
      loadResources(['tenants', 'rooms', 'meta'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to create tenant.");
      throw err;
    }
  };

  // Ids currently being approved. A second click (or retry) while the first
  // request is still running is ignored - approving twice is what used to
  // risk duplicate Advance/Rent invoices for the same tenant.
  const approvingRef = useRef(new Set());
  const handleApproveTenant = async (id) => {
    if (approvingRef.current.has(id)) return;
    approvingRef.current.add(id);
    setActionError(null);
    try {
      const result = await api.approveTenant(id);
      if (result?.tenant) {
        setTens(prev => prev.map(x => x.id === id ? result.tenant : x));
      }
      if (result?.payment) {
        setPays(prev => [...prev, result.payment]);
      }
      if (result?.advancePayment) {
        setPays(prev => [...prev, result.advancePayment]);
      }
      loadResources(['tenants', 'rooms', 'payments'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to approve tenant.");
    } finally {
      approvingRef.current.delete(id);
    }
  };

  const handleRejectTenant = async (id) => {
    setActionError(null);
    try {
      await api.rejectTenant(id);
      setTens(prev => prev.filter(x => x.id !== id));
      loadResources(['tenants', 'rooms'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to reject tenant.");
    }
  };

  const handleCheckoutTenant = async (id) => {
    setActionError(null);
    try {
      await api.checkoutTenant(id);
      setModal(null);
      loadResources(['tenants', 'rooms'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to check out tenant.");
    }
  };

  const handleUpdateProperty = async (id, data) => {
    setActionError(null);
    try {
      const updated = await api.updateProperty(id, data);
      if (updated) setProperties(prev => prev.map(x => x.id === id ? updated : x));
      loadResources(['properties'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to update property.");
      throw err;
    }
  };

  const handleCreateProperty = async (data) => {
    setActionError(null);
    try {
      const created = await api.createProperty(data);
      if (created) setProperties(prev => [...prev, created]);
      loadResources(['properties'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to create property.");
      throw err;
    }
  };

  const handleUpdateRoom = async (id, data) => {
    setActionError(null);
    try {
      const updated = await api.updateRoom(id, data);
      if (updated) setRooms(prev => prev.map(x => x.id === id ? updated : x));
      loadResources(['rooms'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to update room.");
      throw err;
    }
  };

  const handleDeleteRoom = async (id) => {
    setActionError(null);
    try {
      await api.deleteRoom(id);
      setRooms(prev => prev.filter(x => x.id !== id));
      loadResources(['rooms'], true);
    } catch (err) {
      // Backend blocks this with a 409 if the room has any tenant history
      // (Tenant.room is PROTECT) - see apps/common/exceptions.py. The
      // normalized message from api/client.js explains that clearly.
      setActionError(err?.response?.data?.message || "Failed to delete room.");
      throw err;
    }
  };

  // Room shifting. Errors are re-thrown (not put in the global banner) so the
  // Shift Room modal can show them inline. A same-day shift changes which
  // rooms are occupied, so tenants, rooms and payments are all refreshed.
  const handleShiftRoom = async (id, data) => {
    const updated = await api.shiftTenantRoom(id, data);
    if (updated) setTens(prev => prev.map(x => x.id === id ? updated : x));
    loadResources(['tenants', 'rooms', 'payments'], true);
    return updated;
  };

  const handleCancelShift = async (id) => {
    const updated = await api.cancelTenantShift(id);
    if (updated) setTens(prev => prev.map(x => x.id === id ? updated : x));
    loadResources(['tenants', 'rooms'], true);
    return updated;
  };

  const handleUpdateTenant = async (id, data) => {
    setActionError(null);
    try {
      const updated = await api.updateTenant(id, data);
      if (updated) setTens(prev => prev.map(x => x.id === id ? updated : x));
      loadResources(['tenants', 'rooms', 'meta', 'payments'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to update tenant.");
      throw err;
    }
  };

  const handleCreateExpense = async (data) => {
    setActionError(null);
    try {
      const created = await api.createExpense(data, meta?.expenseCategories || []);
      if (created) setExps(prev => [...prev, created]);
      loadResources(['expenses'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to record expense.");
      throw err;
    }
  };

  const handleDeleteExpense = async (id) => {
    setActionError(null);
    try {
      await api.deleteExpense(id);
      setExps(prev => prev.filter(x => x.id !== id));
      // A Broker Commission expense's delete cascades server-side to
      // remove its linked broker payment (user guide s11/s12) - refresh
      // brokerPayments so the Brokers page total stays in sync too.
      loadResources(['expenses', 'brokerPayments'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to delete expense.");
      throw err;
    }
  };

  const handleCreateCustomIncome = async (data) => {
    setActionError(null);
    try {
      const created = await api.createCustomIncome(data);
      if (created) setCustomIncome(prev => [...prev, created]);
      loadResources(['customIncome'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to record custom income.");
      throw err;
    }
  };

  const handleDeletePayment = async (id) => {
    setActionError(null);
    try {
      await api.deletePayment(id);
      setPays(prev => prev.filter(x => x.id !== id));
      loadResources(['payments', 'tenants'], true); // tenants: keeps check-out `outstanding` in sync
    } catch (err) {
      // Backend blocks this (400) if the invoice already has a payment
      // recorded against it (user guide s10: "reverse the payments
      // first") - the normalized message from api/client.js explains it.
      setActionError(err?.response?.data?.message || "Failed to delete receivable.");
      throw err;
    }
  };

  const handleDeleteCustomIncome = async (id) => {
    setActionError(null);
    try {
      await api.deleteCustomIncome(id);
      setCustomIncome(prev => prev.filter(x => x.id !== id));
      loadResources(['customIncome'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to delete custom income.");
      throw err;
    }
  };

  const handleRecordBrokerPayment = async (data) => {
    setActionError(null);
    try {
      const created = await api.createBrokerPayment(data);
      if (created) setBrokerPayments(prev => [...prev, created]);
      // Recording a commission payment auto-creates a matching Broker
      // Commission expense server-side (user guide s12) - refresh
      // expenses too, or the new expense sits invisible on the Expenses
      // page until an unrelated hard reload happens to pull it in.
      loadResources(['brokerPayments', 'expenses'], true);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to record broker payment.");
      throw err;
    }
  };

  if (!user) return <Login onLogin={handleLogin}/>;

  // Show full-screen luxury loading screen on initial app start until core essentials load
  if (bootLoading && !loadedKeys.has('properties')) {
    return <LoadingScreen mode="full" message="Connecting to Zeredia ERP..." sub="Preparing your luxury workspace" />;
  }

  const req = (keys) => keys.filter(k => canLoadResource(user, k));
  const canFin = can(user, 'tenant_financials.view'); // tenant ID / advance / rent / discount details
  const isSA = user.role === 'super_admin'; // Receivables/Expenses are open to staff too now (scoped to their own property server-side) - isSA still gates Brokers, Staff, and Approvals.
  const pendingCount = loadedKeys.has('tenants') ? tens.filter(t => t.st === 'pending_approval').length : 0;

  return (
    <div className="zr-app" style={s.app}>
      <div className="zr-overlay" data-open={navOpen ? "true" : "false"} onClick={() => setNavOpen(false)}/>
      <Sidebar
        open={navOpen}
        onNavigate={() => setNavOpen(false)}
        page={page}
        setPage={setPage}
        user={user}
        logout={handleLogout}
        pendingCount={pendingCount}
      />
      <main className="zr-main" style={s.main}>
        <div className="zr-topbar" style={s.tb}>
          <button className="zr-menu-btn" onClick={() => setNavOpen(true)} aria-label="Open menu"><Menu size={18}/></button>
          <div className="zr-topbar-info" style={{ flex: 1, fontSize: 12, color: T.muted }}>
            <span style={{ color: T.gold }}>●</span>{' '}
            {(() => {
              const rList = Array.isArray(rooms) ? rooms : [];
              const occCount = rList.filter(r => {
                const st = (typeof r?.effectiveStatus === 'object' ? r.effectiveStatus?.id : r?.effectiveStatus)
                  || (typeof r?.status === 'object' ? r.status?.id : r?.status);
                return st === "occupied";
              }).length;
              const vacCount = rList.filter(r => {
                const st = (typeof r?.effectiveStatus === 'object' ? r.effectiveStatus?.id : r?.effectiveStatus)
                  || (typeof r?.status === 'object' ? r.status?.id : r?.status);
                return st === "vacant";
              }).length;
              return `${occCount}/${rList.length} Occupied · ${vacCount} Vacant`;
            })()}
          </div>
          {isSA && pendingCount > 0 && (
            <button
              onClick={() => { navigate('/approvals'); setPage("approvals"); }}
              style={{ ...s.btn, background: `${T.b}22`, color: T.b, padding: "5px 12px", fontSize: 11, display: "flex", alignItems: "center", gap: 5 }}
            >
              <Bell size={12}/>{pendingCount} Pending
            </button>
          )}
          <span className="zr-topbar-role" title={isSA ? "Super Admin" : "Staff"} style={{ fontSize: 13, color: T.txt, fontWeight: 600, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {userDisplayName(user)}
          </span>
          <div style={{ width: 32, height: 32, borderRadius: "50%", background: `${T.gold}22`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: T.gold }}>
            {userInitials(user)}
          </div>
        </div>

        <div className="zr-page" style={s.pg}>
          {actionError && (
            <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "10px 16px", marginBottom: 16, fontSize: 12, color: T.r, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span>{actionError}</span>
              <button onClick={() => setActionError(null)} style={{ background: "none", border: "none", color: T.r, cursor: "pointer", fontWeight: 700 }}>✕</button>
            </div>
          )}

          {error && (
            <div style={{ background: `${T.gold}11`, border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "10px 16px", marginBottom: 16, fontSize: 12, color: T.muted, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span>{error}</span>
              <button onClick={() => loadResources(['meta', 'properties', 'rooms'], true)} style={{ ...s.btn, padding: "4px 12px", fontSize: 11, background: `${T.gold}22`, color: T.gold }}>
                Retry Connection
              </button>
            </div>
          )}

          <ErrorBoundary title="Failed to render current view">
            <Suspense fallback={<LoadingScreen mode="page" message="Loading module..." />}>
              <RouteGuard user={user}>
              <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route
                path="/dashboard"
                element={
                  <DataBoundary
                    required={req(isSA ? ['meta', 'properties'] : ['meta', 'properties', 'rooms', 'tenants', 'payments', 'expenses', 'customIncome'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    name="Dashboard"
                  >
                    <Dashboard rooms={rooms} tens={tens} pays={pays} exps={exps} customIncome={customIncome} properties={properties} user={user} meta={meta}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/properties"
                element={
                  <DataBoundary
                    required={req(['properties'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    name="Properties"
                  >
                    <Properties properties={properties} user={user} meta={meta} setMod={setMod}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/rooms"
                element={
                  <DataBoundary
                    required={req(['properties', 'rooms'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    name="Rooms"
                  >
                    <Rooms rooms={rooms} properties={properties} user={user} meta={meta} setMod={setMod} onDelete={handleDeleteRoom}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/tenants"
                element={
                  <DataBoundary
                    required={req(['properties', 'rooms', 'tenants'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    refresh={['meta', 'payments']}
                    name="Tenants"
                  >
                    <Tenants tens={tens} rooms={rooms} properties={properties} user={user} meta={meta} setMod={setMod} onCheckout={handleCheckoutTenant}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/bookings"
                element={
                  <DataBoundary
                    required={req(['properties', 'rooms', 'tenants'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    refresh={['meta']}
                    name="Bookings"
                  >
                    <Bookings tens={tens} rooms={rooms} properties={properties} user={user} meta={meta} setMod={setMod}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/vacating"
                element={
                  <DataBoundary
                    required={req(['properties'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    name="To Be Vacated"
                  >
                    <ToBeVacated properties={properties} user={user} meta={meta} onCheckout={handleCheckoutTenant}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/history"
                element={
                  <DataBoundary
                    required={req(['properties'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    name="History"
                  >
                    <HistoryPage properties={properties} user={user} meta={meta}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/receivables"
                element={
                  <DataBoundary
                    required={req(['properties', 'rooms', 'tenants', 'payments', 'customIncome'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    name="Receivables"
                  >
                    <Receivables pays={pays} tens={tens} rooms={rooms} properties={properties} customIncome={customIncome} user={user} meta={meta} setMod={setMod} onDeletePayment={handleDeletePayment} onDeleteCustomIncome={handleDeleteCustomIncome} onSyncPaymentsThrough={handleSyncPaymentsThrough} payError={payError} onRetryPayments={() => fetchPayments(billThroughRef.current).catch(() => {})}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/payment-history"
                element={
                  <DataBoundary
                    required={req(['properties'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    name="Payment History"
                  >
                    <PaymentHistory properties={properties} user={user} meta={meta}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/bad-debt"
                element={
                  <DataBoundary
                    required={req(['properties'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    name="Bad Debt"
                  >
                    <BadDebt properties={properties} user={user} onChanged={() => loadResources(['payments', 'tenants'], true)}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/expenses"
                element={
                  <DataBoundary
                    required={req(['properties', 'expenses'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    name="Expenses"
                  >
                    <Expenses exps={exps} properties={properties} user={user} meta={meta} setMod={setMod} onDelete={handleDeleteExpense}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/reconciliation"
                element={
                  can(user, 'reconciliation.view') ? (
                    <DataBoundary
                      required={req(['properties'])}
                      loadedKeys={loadedKeys}
                      loadResources={loadResources}
                      name="Reconciliation"
                    >
                      <Reconciliation
                        properties={properties}
                        user={user}
                        onCancelled={(kind) => loadResources(
                          kind === 'payment' ? ['payments', 'tenants']
                            : kind === 'income' ? ['customIncome']
                            : ['expenses', 'tenants'],
                          true
                        )}
                        onApproved={(kinds = []) => {
                          // Approved money now counts in the accounts, so refresh every
                          // cached list that reads it (same kind mapping as onCancelled).
                          const keys = new Set();
                          kinds.forEach(k => {
                            if (k === 'payment') { keys.add('payments'); keys.add('tenants'); }
                            else if (k === 'income') keys.add('customIncome');
                            else { keys.add('expenses'); keys.add('tenants'); }
                          });
                          if (keys.size) loadResources([...keys], true);
                        }}
                      />
                    </DataBoundary>
                  ) : <Navigate to="/dashboard" replace />
                }
              />
              <Route
                path="/reports"
                element={
                  <DataBoundary
                    required={req(['properties'])}
                    loadedKeys={loadedKeys}
                    loadResources={loadResources}
                    name="Reports"
                  >
                    <Reports properties={properties} user={user} meta={meta}/>
                  </DataBoundary>
                }
              />
              <Route
                path="/brokers"
                element={
                  can(user, 'brokers.view') ? (
                    <DataBoundary
                      required={req(['properties', 'brokerPayments'])}
                      loadedKeys={loadedKeys}
                      loadResources={loadResources}
                      name="Brokers"
                    >
                      <Brokers brokerPayments={brokerPayments} user={user} meta={meta} setMod={setMod} onBrokersChanged={() => loadResources(['meta'], true)}/>
                    </DataBoundary>
                  ) : <Navigate to="/dashboard" replace />
                }
              />
              <Route
                path="/approvals"
                element={
                  isSA ? (
                    <DataBoundary
                      required={req(['properties', 'rooms', 'tenants'])}
                      loadedKeys={loadedKeys}
                      loadResources={loadResources}
                      refresh={['meta']}
                    name="Approvals"
                    >
                      <Approvals tens={tens} rooms={rooms} properties={properties} onApprove={handleApproveTenant} onReject={handleRejectTenant}/>
                    </DataBoundary>
                  ) : <Navigate to="/dashboard" replace />
                }
              />
              <Route
                path="/permissions"
                element={
                  isSA ? <Permissions/> : <Navigate to="/dashboard" replace />
                }
              />
              <Route
                path="/staff"
                element={
                  isSA ? (
                    <DataBoundary
                      required={req(['properties', 'staff'])}
                      loadedKeys={loadedKeys}
                      loadResources={loadResources}
                      name="Staff"
                    >
                      <Staff staff={staff} setStaff={setStaff} properties={properties} meta={meta}/>
                    </DataBoundary>
                  ) : <Navigate to="/dashboard" replace />
                }
              />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
              </RouteGuard>
          </Suspense>
        </ErrorBoundary>
        </div>
      </main>

      {/* Modals */}
      {modal === "addProperty" && (
        <Mo title="Add New Property" onClose={() => setModal(null)}>
          <AddPropertyModal properties={properties} meta={meta} onClose={() => setModal(null)} onAdd={handleCreateProperty}/>
        </Mo>
      )}

      {modal === "addTenant" && (
        <Mo title="New Tenant Booking" onClose={() => setModal(null)} wide>
          <ErrorBoundary title="Failed to load booking form">
            <AddTenantModal rooms={rooms} tens={tens} properties={properties} meta={meta} onClose={() => setModal(null)} onAdd={handleCreateTenant}/>
          </ErrorBoundary>
        </Mo>
      )}

      {modal === "addRoom" && (
        <Mo title="Add New Room" onClose={() => setModal(null)} wide>
          <AddRoomModal properties={properties} meta={meta} onClose={() => setModal(null)} onAdd={handleCreateRoom}/>
        </Mo>
      )}

      {modal === "addExpense" && (
        <Mo title="Add Expense" onClose={() => setModal(null)}>
          <AddExpenseModal rooms={rooms} tens={tens} properties={properties} meta={meta} onClose={() => setModal(null)} onAdd={handleCreateExpense}/>
        </Mo>
      )}

      {modal === "addCustomIncome" && (
        <Mo title="Record Custom Income" onClose={() => setModal(null)}>
          <AddCustomIncomeModal properties={properties} meta={meta} onClose={() => setModal(null)} onAdd={handleCreateCustomIncome}/>
        </Mo>
      )}

      {modal === "recordByRoom" && (
        <Mo title="Record Payment by Property / Room" onClose={() => setModal(null)} wide>
          <RecordByRoomModal pays={pays} tens={tens} rooms={rooms} properties={properties} meta={meta} onClose={() => setModal(null)} onRecord={handleRecordPayment}/>
        </Mo>
      )}

      {modal === "roomDetail" && (
        <Mo title={`Room ${mData?.no || mData?.number || ''} — Details`} onClose={() => setModal(null)} wide>
          <ErrorBoundary title="Failed to display room details">
            <RoomDetailModal room={mData} tens={tens} pays={pays} properties={properties} user={user} setMod={setMod} onDelete={handleDeleteRoom} onClose={() => setModal(null)}/>
          </ErrorBoundary>
        </Mo>
      )}

      {modal === "recordPayment" && (
        <Mo title="Record Payment" onClose={() => setModal(null)}>
          <RecordPaymentModal payment={mData} tens={tens} rooms={rooms} meta={meta} onClose={() => setModal(null)} onRecord={handleRecordPayment}/>
        </Mo>
      )}

      {modal === "recordTenantRent" && (
        <Mo title="Record Payment" onClose={() => setModal(null)} wide>
          <RecordTenantRentModal group={mData} tens={tens} meta={meta} onClose={() => setModal(null)} onRecord={handleRecordPayment}/>
        </Mo>
      )}

      {modal === "recordBrokerPayment" && (
        <Mo title="Record Broker Commission Payment" onClose={() => setModal(null)}>
          <RecordBrokerPaymentModal tenant={mData} meta={meta} properties={properties} onClose={() => setModal(null)} onRecord={handleRecordBrokerPayment}/>
        </Mo>
      )}

      {modal === "brokerSettings" && (
        <Mo title="Broker Commission Rates" onClose={() => setModal(null)}>
          <BrokerSettingsModal onClose={() => setModal(null)} onSaved={() => loadResources(['brokerPayments'], true)}/>
        </Mo>
      )}

      {modal === "editProperty" && (
        <Mo title="Edit Property" onClose={() => setModal(null)}>
          <EditPropertyModal property={mData} properties={properties} meta={meta} onClose={() => setModal(null)} onSave={handleUpdateProperty}/>
        </Mo>
      )}

      {modal === "editRoom" && (
        <Mo title="Edit Room" onClose={() => setModal(null)} wide>
          <ErrorBoundary title="Failed to load edit room form">
            <EditRoomModal room={mData} properties={properties} meta={meta} onClose={() => setModal(null)} onSave={handleUpdateRoom}/>
          </ErrorBoundary>
        </Mo>
      )}

      {modal === "editTenant" && (
        <Mo title="Edit Tenant" onClose={() => setModal(null)} wide>
          <EditTenantModal tenant={mData} tens={tens} room={rooms.find(r => r.id === mData?.room)} meta={meta} onClose={() => setModal(null)} onSave={handleUpdateTenant}/>
        </Mo>
      )}

      {modal === "shiftRoom" && mData && (
        <Mo title="Shift Room" onClose={() => setModal(null)} wide>
          <ShiftRoomModal
            tenant={tens.find(t => t.id === mData.id) || mData}
            rooms={rooms}
            meta={meta}
            isSA={canFin}
            onClose={() => setModal(null)}
            onShift={handleShiftRoom}
            onCancelShift={handleCancelShift}
          />
        </Mo>
      )}

      {modal === "tenantDetail" && mData && (
        <Mo title="Tenant Details" onClose={() => setModal(null)} wide>
          {(() => {
            // Live row (refreshed on open) so a just-made room shift shows up here.
            const t = tens.find(x => x.id === mData.id) || mData;
            const room = rooms.find(r => r.id === t.room);
            const listedRent = room?.rent ?? t.roomRent;
            const disc = t.discountAmount ?? (listedRent > t.br ? listedRent - t.br : 0);
            const propName = t.propertyName || properties.find(p => p.id === t.p)?.name || "—";
            const roomType = (typeof room?.type === "object" ? room?.type?.name : room?.type) || t.roomType || "—";
            const roomTerm = room?.term || t.roomTerm || "";
            const ds = t.discountSchedule || [];
            // Room moves, newest first. The latest COMPLETED one drives the
            // "Shifted On / From / To" summary; a SCHEDULED one is still pending.
            const roomShifts = t.roomShifts || [];
            const lastShift = roomShifts.find(sh => sh.status === "completed");
            const nextShift = t.scheduledShift;
            const roomLabel = (no, fl) => `Room ${no}${fl != null && fl !== "" ? ` · Floor ${fl}` : ""}`;

            return (
              <div>
                {can(user, 'tenants.edit') && (
                  <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
                    <button onClick={() => setMod("editTenant", t)} style={{ ...s.btn, background: "rgba(25,103,253,0.15)", color: T.gold, padding: "5px 10px", fontSize: 11 }}>
                      ✏ Edit
                    </button>
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, background: T.bg, borderRadius: 10, padding: 14, marginBottom: 14 }}>
                  {[
                    ["Property", propName],
                    ["Room", `${room?.no ?? t.roomNo ?? "—"} · ${roomType}`],
                    ["Floor", room?.fl ?? t.roomFloor ?? "—"],
                    ["Listed Rent", listedRent != null ? `${AED(listedRent)}${roomTerm ? ` / ${String(roomTerm).toLowerCase()}` : ""}` : "—"],
                    ["Name", t.name],
                    ["Phone", t.ph],
                    ["Email", t.em],
                    ["Broker", t.broker ? `${t.broker}${t.brokerIsStaff ? ' (Staff)' : ''}` : "—"],
                    ["Check-In", fmt(t.ci)],
                    ["Check-Out", fmt(t.co)],
                    ["ID", canFin ? `${t.idT}: ${t.idN}` : "restricted"],
                    ["Advance", canFin ? AED(t.adv) : "restricted"],
                    ...(canFin ? [["Agreed Rent", AED(t.br)]] : []),
                    ...(canFin && lastShift?.newRent != null && (t.currentRent ?? t.br) !== t.br ? [["Current Rent (after shift)", AED(t.currentRent)]] : []),
                    ...(canFin && nextShift?.newRent != null ? [[`Rent from ${fmt(nextShift.date)} (after shift)`, AED(nextShift.newRent)]] : []),
                    ...(canFin && disc > 0 ? [["Base Discount", AED(disc)]] : []),
                    ...(lastShift ? [
                      ["Shifted On", fmt(lastShift.date)],
                      ["Shifted From", roomLabel(lastShift.fromRoom, lastShift.fromFloor)],
                      ["Shifted To", roomLabel(lastShift.toRoom, lastShift.toFloor)],
                    ] : []),
                    ["Status", t.displayStatus || t.st]
                  ].map(([k, v]) => v ? (
                    <div key={k}>
                      <div style={{ fontSize: 10, color: T.muted }}>{k}</div>
                      {v === "restricted" ? (
                        <span style={{ background: `${T.muted}33`, borderRadius: 4, padding: "2px 8px", fontSize: 12, color: T.muted }}>
                          Restricted
                        </span>
                      ) : (
                        <div style={{ fontSize: 13, fontWeight: 600, color: k === "Base Discount" ? "#EC4899" : T.txt }}>
                          {v}
                        </div>
                      )}
                    </div>
                  ) : null)}
                </div>

                {canFin && ds.length > 0 && (
                  <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 14 }}>
                    <div style={{ fontSize: 10, color: "#EC4899", marginBottom: 8, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      Discount Schedule
                    </div>
                    {ds.map((d, i) => (
                      <div key={i} style={{ display: "flex", gap: 12, padding: "5px 0", borderBottom: `1px solid ${T.bdr}`, fontSize: 12 }}>
                        <span style={{ color: T.muted }}>
                          {d.fromMonth !== d.toMonth ? `${fmtMon(d.fromMonth)} – ${fmtMon(d.toMonth)}` : fmtMon(d.fromMonth)}
                        </span>
                        <span style={{ fontWeight: 700, color: T.gold }}>{AED(d.discountedRent)}/mo</span>
                        <span style={{ color: "#EC4899" }}>Saving: {AED(t.br - parseFloat(d.discountedRent || 0))}/mo</span>
                        {d.note && <span style={{ color: T.muted, fontStyle: "italic" }}>{d.note}</span>}
                      </div>
                    ))}
                  </div>
                )}

                {(roomShifts.length > 0) && (
                  <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 14 }}>
                    <div style={{ fontSize: 10, color: T.muted, marginBottom: 8, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      Room Shift History
                    </div>
                    {nextShift && (
                      <div style={{ background: `${T.a}18`, border: `1px solid ${T.a}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 8, fontSize: 12, color: T.txt }}>
                        Scheduled: moves from Room {nextShift.fromRoom} to Room {nextShift.toRoom} on {fmt(nextShift.date)}.
                      </div>
                    )}
                    {roomShifts.map(sh => (
                      <div key={sh.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, padding: "8px 0", borderBottom: `1px solid ${T.bdr}`, fontSize: 12 }}>
                        <div>
                          <div style={{ fontWeight: 600, color: T.txt }}>
                            {roomLabel(sh.fromRoom, sh.fromFloor)} → {roomLabel(sh.toRoom, sh.toFloor)}
                          </div>
                          <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>
                            {sh.propertyName ? `${sh.propertyName} · ` : ""}Shifted on {fmt(sh.date)}
                            {sh.by ? ` · by ${sh.by}` : ""}
                            {sh.completedAt ? ` · recorded ${fmt(sh.completedAt)}` : ""}
                          </div>
                          {canFin && sh.fromRent != null && sh.toRent != null && (
                            <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>
                              Listed rent: {AED(sh.fromRent)} → {AED(sh.toRent)}
                              {sh.newRent != null && <> · Rent from {fmt(sh.date)}: <b>{AED(sh.newRent)}</b></>}
                            </div>
                          )}
                          {canFin && (sh.discountSchedule || []).length > 0 && (
                            <div style={{ fontSize: 11, color: "#EC4899", marginTop: 2 }}>
                              Discount: {sh.discountSchedule.map(d => {
                                const when = d.fromMonth !== d.toMonth ? `${fmtMon(d.fromMonth)} – ${fmtMon(d.toMonth)}` : fmtMon(d.fromMonth);
                                const base = sh.newRent ?? sh.toRent;
                                const off = base != null ? Number(base) - Number(d.discountedRent) : null;
                                return off != null && off > 0
                                  ? `${when}: ${AED(off)} off → rent ${AED(d.discountedRent)}/mo`
                                  : `${when}: rent ${AED(d.discountedRent)}/mo`;
                              }).join(", ")}
                            </div>
                          )}
                        </div>
                        <span style={{ ...s.pill, background: sh.status === "completed" ? `${T.g}22` : `${T.a}22`, color: sh.status === "completed" ? T.g : T.a, whiteSpace: "nowrap" }}>
                          {sh.status === "completed" ? "Shifted" : "Scheduled"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 14 }}>
                  <div style={{ fontSize: 10, color: T.muted, marginBottom: 8, fontWeight: 700, textTransform: "uppercase" }}>Documents</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {(t.docs || []).map(d => (
                      <span key={d} style={{ ...s.pill, background: `${T.g}22`, color: T.g }}>{d}</span>
                    ))}
                  </div>
                </div>

                {can(user, 'receivables.view') && (
                  <div style={{ background: T.bg, borderRadius: 10, padding: 14 }}>
                    <div style={{ fontSize: 10, color: T.muted, marginBottom: 8, fontWeight: 700, textTransform: "uppercase" }}>Payment History</div>
                    {pays.filter(p => p.ten === t.id).map(py => (
                      <div key={py.id} style={{ padding: "8px 0", borderBottom: `1px solid ${T.bdr}` }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                          <div>
                            <div style={{ fontSize: 12 }}>{py.per}</div>
                            <div style={{ fontSize: 10, color: T.muted }}>Due {fmt(py.due)} · {AED(py.amt)}</div>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <Badge v={accountsStatus(py)}/>
                            {py.balance > 0 && (
                              <button onClick={() => setMod("recordPayment", py)} style={{ ...s.btn, background: `${T.g}22`, color: T.g, padding: "4px 10px", fontSize: 11 }}>
                                Record
                              </button>
                            )}
                          </div>
                        </div>
                        {(py.transactions || []).length > 0 && (
                          <div style={{ paddingLeft: 10, borderLeft: `2px solid ${T.bdr}` }}>
                            {py.transactions.map(tx => (
                              <div key={tx.id || tx.date} style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: T.muted, padding: "2px 0" }}>
                                <span>{fmt(tx.date)}</span>
                                <MethodTag m={tx.method}/>
                                {tx.approval_status === "pending"
                                  ? <span style={{ color: T.muted, fontWeight: 600 }}>{AED(tx.amt)} · Pending approval</span>
                                  : <span style={{ color: T.g, fontWeight: 600 }}>{AED(tx.amt)}</span>}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                    {pays.filter(p => p.ten === t.id).length === 0 && (
                      <p style={{ fontSize: 12, color: T.muted }}>No payment records.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </Mo>
      )}
    </div>
  );
}