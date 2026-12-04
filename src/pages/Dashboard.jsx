import { useEffect, useState, useCallback } from 'react';
import { DoorOpen, TrendingUp, AlertCircle, ShieldCheck, Ban, Users, CreditCard, Receipt, Wallet } from 'lucide-react';
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { T, s, PC, TTP } from '../utils/theme.js';
import { AED, fmt } from '../utils/helpers.js';
import { St, RD } from '../components/UI.jsx';
import Logo from '../components/Logo.jsx';
import LoadingScreen from '../components/LoadingScreen.jsx';
import * as api from '../api/index.js';
import { can } from '../utils/permissions.js';

export default function Dashboard({
  rooms = [],
  tens = [],
  pays = [],
  exps = [],
  customIncome = [],
  properties = [],
  user
}) {
  const [stats, setStats] = useState(null);
  // Super admin's dashboard is driven by /dashboard/summary/ (the full rooms/tenants/payments
  // lists are no longer preloaded for it), so track that request to avoid showing zeros.
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsFailed, setStatsFailed] = useState(false);
  const [reportSummary, setReportSummary] = useState(null);
  const [receivablesPropId, setReceivablesPropId] = useState(null);
  // Month filters (YYYY-MM) for the two receivables cards - independent of each other.
  const [recvMonth, setRecvMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [propMonth, setPropMonth] = useState(() => new Date().toISOString().slice(0, 7));
  // Receivables fetched per month from /dashboard/receivables/ (current month comes from the summary).
  const [recvCache, setRecvCache] = useState({});
  // "all" = portfolio-wide advance figures; otherwise a property id.
  const [advancePropId, setAdvancePropId] = useState("all");

  const isSA = user?.role === "super_admin";
  const canViewRevenue = can(user, 'revenue.view');

  const loadReportSummary = useCallback(async () => {
    try {
      const data = await api.getReportSummary({ months: 5 });
      if (data?.monthly) setReportSummary(data.monthly);
    } catch {
      // Graceful
    }
  }, []);

  // Try fetching backend dashboard statistics if available
  const loadBackendStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsFailed(false);
    try {
      const data = await api.getDashboardStats();
      if (data) setStats(data);
      else setStatsFailed(true);
      // The summary already carries `monthlyRevenue`; only fall back to the separate call without it.
      if (!data?.monthlyRevenue) loadReportSummary();
    } catch {
      // Backend not running or endpoint not yet ready — staff fall back to data props;
      // super admin has no preloaded lists, so the page shows an error with Retry instead of zeros.
      setStatsFailed(true);
      loadReportSummary();
    } finally {
      setStatsLoading(false);
    }
  }, [loadReportSummary]);

  useEffect(() => {
    loadBackendStats();
  }, [loadBackendStats]);

  // Derive stats from backend records if direct aggregated stats endpoint not returned
  const myRooms = isSA ? rooms : rooms.filter(r => r.p === user?.prop);
  const occ = stats?.occupancy?.occupied ?? myRooms.filter(r => (r.effectiveStatus || r.status) === "occupied").length;
  const vac = stats?.occupancy?.vacant ?? myRooms.filter(r => (r.effectiveStatus || r.status) === "vacant").length;
  const totalRooms = stats?.occupancy?.total_rooms ?? myRooms.length;

  // Net Revenue = rent collected + custom income - operating expenses.
  // Advance/deposit *collections* (Payment.type === "advance") are
  // deliberately excluded here - a deposit is money held for the tenant,
  // not earnings - only rent-type payments count as income (matches
  // apps/dashboard/views.py's `_financials()` on the backend). Advance
  // *returns* are excluded too (see the netRevenue comment below) -
  // refunding a deposit is cash out, not a business cost.
  const rentCollected = stats?.financials?.income?.rent_collected ?? pays
    .filter(p => p.type !== "advance" && !String(p.id).startsWith("adv-"))
    .reduce((a, p) => a + (p.collected ?? (p.transactions || []).reduce((x, t) => x + (t.amt || 0), 0)), 0);
  const customIncomeTotal = stats?.financials?.income?.custom_income ?? customIncome.reduce((a, c) => a + (c.amt || 0), 0);
  const totalCollected = stats?.financials?.income?.total ?? (rentCollected + customIncomeTotal);
  const advanceReturns = stats?.financials?.expenses?.advance_returns ?? exps.filter(e => e.isAdvanceReturn || e.cat === "Advance Return").reduce((a, e) => a + (e.amt || 0), 0);
  const operationalExpenses = stats?.financials?.expenses?.operational ?? exps.filter(e => !(e.isAdvanceReturn || e.cat === "Advance Return")).reduce((a, e) => a + (e.amt || 0), 0);
  // Net Income is never reduced by advance/deposit returns - refunding a
  // deposit is a cash outflow, not a business cost (user guide s2/s4).
  // The real backend path (`stats.financials.net_revenue`) already gets
  // this right; this fallback (used only when the backend stats endpoint
  // isn't reachable) used to subtract `advanceReturns` too, which would
  // make an offline dashboard silently under-report profit. Fixed to
  // match: Net Income = (Rent collected + Custom income) − Operating
  // expenses only.
  const netRevenue = stats?.financials?.net_revenue ?? (totalCollected - operationalExpenses);

  const overdueInvoices = pays.filter(p => p.status === "overdue" || (p.balance > 0 && new Date(p.due) < new Date()));
  const overdueAmount = stats?.financials?.overdue?.amount ?? overdueInvoices.reduce((a, p) => a + (p.balance ?? p.amt), 0);
  const overdueCount = stats?.financials?.overdue?.count ?? overdueInvoices.length;

  const activeTenants = tens.filter(t => t.st === "active");
  // Advance Held = deposit cash actually received (transactions on advance
  // payments) minus deposits already refunded - not the tenant's stated
  // advance amount. Fallback only; the backend value is used when available.
  const isAdvancePay = p => p.type === "advance" || String(p.id).startsWith("adv-");
  const advanceReceived = pays
    .filter(isAdvancePay)
    .reduce((a, p) => a + (p.collected ?? (p.transactions || []).reduce((x, t) => x + (t.amt || 0), 0)), 0);
  const advanceReturnedAllTime = exps
    .filter(e => e.isAdvanceReturn || e.cat === "Advance Return")
    .reduce((a, e) => a + (e.amt || 0), 0);
  const advanceHeld = stats?.financials?.advance_held ?? (advanceReceived - advanceReturnedAllTime);
  // Bad Debt = approved write-offs only (pending/rejected are excluded by the backend).
  const badDebtAmount = Number(stats?.financials?.bad_debt?.amount ?? 0);
  const badDebtCount = Number(stats?.financials?.bad_debt?.count ?? 0);
  const activeTenantsCount = stats?.active_tenant_count ?? (isSA ? activeTenants.length : activeTenants.filter(t => t.p === user?.prop).length);

  const curMon = new Date().toISOString().slice(0, 7);
  // Select-month options: next 3 months + current month + 8 previous (12 total), newest first.
  const monthOptions = Array.from({ length: 12 }, (_, i) => {
    const [y, m] = curMon.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + 3 - i, 1));
    return {
      value: d.toISOString().slice(0, 7),
      label: `${d.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })} - ${d.getUTCFullYear()}`
    };
  });
  // Super admin: fetch a non-current month on demand (current month already comes with the summary).
  useEffect(() => {
    if (!isSA) return;
    [recvMonth, propMonth].forEach(mon => {
      if (mon === curMon || recvCache[mon]) return;
      api.getDashboardReceivables({ month: mon })
        .then(data => {
          if (data?.this_month_receivables) setRecvCache(c => ({ ...c, [mon]: data.this_month_receivables }));
        })
        .catch(() => {
          // Graceful: falls back to figures computed from `pays`
        });
    });
  }, [isSA, recvMonth, propMonth, curMon]); // eslint-disable-line react-hooks/exhaustive-deps
  const rentPaysOf = mon => pays.filter(p => !isAdvancePay(p) && p.due && p.due.startsWith(mon));
  const recvFor = mon => (mon === curMon ? stats?.financials?.this_month_receivables : recvCache[mon]);
  // Rent only: real advance invoices carry type "advance" (their ids are not
  // "adv-" prefixed), so filter on type too or they leak into the rent card.
  const monthPays = rentPaysOf(recvMonth);
  // Whole-dirham rounding BEFORE subtracting, so Total - Collected =
  // Outstanding always holds on screen (the backend does the same).
  const mnBackend = recvFor(recvMonth);
  const mnTotal = mnBackend ? Number(mnBackend.total) : Math.round(monthPays.reduce((a, p) => a + (p.amt || 0), 0));
  const mnColl = mnBackend ? Number(mnBackend.collected) : Math.round(monthPays.reduce((a, p) => a + (p.collected ?? 0), 0));
  // Cash / Bank split of the collected amount (approved money only).
  const isApprovedTx = t => (t.approval_status ?? "approved") === "approved";
  const splitColl = (list, method) => Math.round(list.reduce((a, p) => a + (p.transactions || [])
    .filter(t => t.method === method && isApprovedTx(t)).reduce((x, t) => x + (t.amt || 0), 0), 0));
  const mnCash = mnBackend ? Number(mnBackend.collected_cash ?? 0) : splitColl(monthPays, "cash");
  const mnBank = mnBackend ? Number(mnBackend.collected_bank ?? 0) : splitColl(monthPays, "bank");
  const mnOutstanding = mnBackend ? Number(mnBackend.balance) : (mnTotal - mnColl);
  const unpaidCount = mnBackend?.unpaid_count ?? monthPays.filter(p => p.status !== "paid").length;
  const recoveryRate = stats?.monthReceivables?.recoveryRate ?? (mnTotal > 0 ? ((mnColl / mnTotal) * 100).toFixed(0) : 0);

  // Per-property breakdown for the "This Month's Receivables by Property"
  // card. Computed locally from `pays` (via `p.p`, the property id the
  // payment's room belongs to) rather than the backend stats aggregate,
  // since that aggregate is org-wide and not split by property.
  const availableProperties = isSA ? properties : properties.filter(p => p.id === user?.prop);
  const selectedPropId = receivablesPropId ?? user?.prop ?? availableProperties[0]?.id ?? null;
  const propRecv = recvFor(propMonth);
  const propMonthPays = selectedPropId != null
    ? rentPaysOf(propMonth).filter(p => String(p.p) === String(selectedPropId))
    : [];
  // Super admin: use the backend's per-property row (same calculation as the
  // overall card, so the rows always add up to it). Staff have no `financials`
  // block, so they fall back to the local computation from `pays`.
  const propBackend = propRecv
    ? (propRecv.by_property || []).find(r => String(r.property_id) === String(selectedPropId))
    : null;
  const propTotal = propRecv
    ? Number(propBackend?.total ?? 0)
    : Math.round(propMonthPays.reduce((a, p) => a + (p.amt || 0), 0));
  const propColl = propRecv
    ? Number(propBackend?.collected ?? 0)
    : Math.round(propMonthPays.reduce((a, p) => a + (p.collected ?? 0), 0));
  const propCash = propRecv ? Number(propBackend?.collected_cash ?? 0) : splitColl(propMonthPays, "cash");
  const propBank = propRecv ? Number(propBackend?.collected_bank ?? 0) : splitColl(propMonthPays, "bank");
  const propOutstanding = propTotal - propColl;
  const propUnpaidCount = propRecv
    ? (propBackend?.unpaid_count ?? 0)
    : propMonthPays.filter(p => p.status !== "paid").length;
  const propRecoveryRate = propTotal > 0 ? ((propColl / propTotal) * 100).toFixed(0) : 0;

  // Advance summary card: Advance (deposits received) - Advance Return
  // (deposits refunded) = Net, all-time like Advance Held. Super admin gets
  // the backend's per-property rows (+ portfolio total); staff / offline
  // fall back to computing from `pays` and `exps` for their property.
  const advBackend = stats?.financials?.advance_summary;
  const advPays = pays.filter(isAdvancePay);
  const advReturnExps = exps.filter(e => e.isAdvanceReturn || e.cat === "Advance Return");
  const advLocal = (propId) => {
    const inScope = x => propId === "all" || String(x) === String(propId);
    const adv = Math.round(advPays
      .filter(p => inScope(p.p))
      .reduce((a, p) => a + (p.collected ?? (p.transactions || []).reduce((x, t) => x + (t.amt || 0), 0)), 0));
    const ret = Math.round(advReturnExps
      .filter(e => inScope(e.p))
      .reduce((a, e) => a + (e.amt || 0), 0));
    return { advance: adv, advance_return: ret, net: adv - ret };
  };
  const advEffectiveId = isSA ? advancePropId : (user?.prop ?? availableProperties[0]?.id ?? "all");
  const advRow = (() => {
    if (advBackend) {
      if (advEffectiveId === "all") return advBackend;
      return (advBackend.by_property || []).find(r => String(r.property_id) === String(advEffectiveId))
        || { advance: 0, advance_return: 0, net: 0 };
    }
    return advLocal(advEffectiveId);
  })();
  const advTotal = Number(advRow.advance || 0);
  const advReturn = Number(advRow.advance_return || 0);
  const advNet = Number(advRow.net ?? (advTotal - advReturn));

  const monthlyRevenue = stats?.monthlyRevenue || reportSummary || [];

  const paymentStatusBreakdown = stats?.paymentStatusBreakdown || [
    { name: "Collected", value: totalCollected },
    { name: "Pending", value: pays.filter(p => p.status === "pending").reduce((a, p) => a + (p.amt || 0), 0) },
    { name: "Overdue", value: overdueAmount }
  ].filter(x => x.value > 0);

  // Group breakdown
  const portfolioBreakdown = stats?.portfolioBreakdown || (() => {
    const map = {};
    properties.forEach(p => {
      const g = p.group?.name || "Portfolio";
      if (!map[g]) map[g] = { name: g, occ: 0, vac: 0 };
      const pRooms = rooms.filter(r => r.p === p.id);
      map[g].occ += pRooms.filter(r => (r.effectiveStatus || r.status) === "occupied").length;
      map[g].vac += pRooms.filter(r => (r.effectiveStatus || r.status) === "vacant").length;
    });
    return Object.values(map);
  })();

  const leavingSoon = stats?.leavingSoon || tens
    .filter(t => {
      if (t.st !== "active" || !t.co) return false;
      const days = Math.ceil((new Date(t.co) - new Date()) / 864e5);
      return days >= 0 && days <= 15;
    })
    .map(t => {
      const r = rooms.find(rm => rm.id === t.room);
      const p = properties.find(pr => pr.id === t.p);
      const days = Math.ceil((new Date(t.co) - new Date()) / 864e5);
      return {
        id: t.id,
        name: t.name,
        ph: t.ph,
        propName: p?.name || t.propertyName || "—",
        roomNo: r?.no || t.roomNo || "—",
        co: t.co,
        daysLeft: days
      };
    });

  // Super admin: nothing real to show until the summary arrives (the lists used by the
  // fallbacks above are not preloaded), so never render AED 0 / 0 rooms in the meantime.
  if (isSA && !stats) {
    if (statsLoading) return <LoadingScreen mode="page" message="Loading dashboard..." />;
    return (
      <div style={{ ...s.card, textAlign: "center", padding: 40 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: T.r, marginBottom: 8 }}>
          Unable to load the dashboard
        </div>
        <div style={{ fontSize: 13, color: T.muted, marginBottom: 16 }}>
          The server did not return the dashboard data. Please check your connection and try again.
        </div>
        <button
          onClick={loadBackendStats}
          style={{ ...s.btn, background: T.gold, color: T.white }}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div>
      <div style={{
        background: "linear-gradient(135deg,#1967FD 0%,#5990FF 100%)",
        borderRadius: 16,
        padding: "22px 28px",
        marginBottom: 24,
        border: `1px solid ${T.bdr}`,
        display: "flex",
        alignItems: "center",
        gap: 18
      }}>
        <Logo w={170} variant="horizontal" theme="white" />
        <div style={{ borderLeft: "1px solid rgba(255,255,255,0.2)", paddingLeft: 18 }}>
          <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: "0.08em", color: T.white, marginBottom: 2 }}>
            Property Portfolio
          </div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.85)" }}>UAE Operations</div>
        </div>
        <div style={{ marginLeft: "auto", textAlign: "right" }}>
          <div style={{ fontSize: 26, fontWeight: 700, color: T.white }}>
            {occ}/{totalRooms}
          </div>
          <div style={{ fontSize: 11, color: T.white, opacity: 0.8 }}>Rooms Occupied</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: `repeat(${canViewRevenue ? 5 : 4},1fr)`, gap: 14, marginBottom: 14 }}>
        <St
          icon={DoorOpen}
          label="Occupancy"
          value={`${occ}/${totalRooms}`}
          sub={`${vac} vacant`}
          col={T.g}
        />
        {canViewRevenue ? (
          <St
            icon={TrendingUp}
            label="Net Revenue"
            value={AED(netRevenue)}
            sub={advanceReturns > 0 ? `Excl. ${AED(advanceReturns)} in returns` : "Net income"}
            col={T.gold}
          />
        ) : (
          <div style={s.card}>
            <div style={{ fontSize: 11, color: T.muted, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>
              Revenue
            </div>
            <RD/>
          </div>
        )}
        {canViewRevenue && (
          <St
            icon={Receipt}
            label="Expenses"
            value={AED(operationalExpenses)}
            sub="This month · excl. advance returns"
            col={T.r}
          />
        )}
        {canViewRevenue ? (
          <St
            icon={AlertCircle}
            label="Overdue"
            value={AED(overdueAmount)}
            sub={`${overdueCount} invoices`}
            col={T.r}
          />
        ) : (
          <St
            icon={AlertCircle}
            label="Overdue Invoices"
            value={overdueCount}
            sub="invoices"
            col={T.r}
          />
        )}
        {canViewRevenue ? (
          <St
            icon={Ban}
            label="Bad Debt"
            value={AED(badDebtAmount)}
            sub={`${badDebtCount} invoice${badDebtCount === 1 ? "" : "s"} written off`}
            col={T.r}
          />
        ) : (
          <St
            icon={Users}
            label="Active Tenants"
            value={activeTenantsCount}
            sub="in assigned portfolio"
            col={T.b}
          />
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginBottom: 20 }}>
        <div style={{ ...s.card, borderLeft: `3px solid ${T.partial}`, gridColumn: "span 3", display: "flex", flexDirection: "column", gap: 0, padding: 0, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 20px", borderBottom: `1px solid ${T.bdr}`, flexWrap: "wrap", gap: 8 }}>
            <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", display: "flex", alignItems: "center", gap: 5 }}>
              <CreditCard size={11} color={T.partial}/>This Month's Receivables (Rent)
            </div>
            <select
              style={{ ...s.sel, width: 170, fontSize: 12 }}
              value={recvMonth}
              onChange={e => setRecvMonth(e.target.value)}
              aria-label="Select month"
            >
              {monthOptions.map(m => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>
          <div style={{ display: "flex" }}>
          <div style={{ flex: 1, padding: "14px 20px", borderRight: `1px solid ${T.bdr}` }}>
            <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Total Receivable</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: T.txt }}>{AED(mnTotal)}</div>
            <div style={{ fontSize: 11, color: T.muted }}>{recvMonth === curMon ? "Due this month" : "Due in selected month"}</div>
          </div>
          <div style={{ flex: 1, padding: "14px 20px", borderRight: `1px solid ${T.bdr}` }}>
            <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Collected</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: T.g }}>{AED(mnColl)}</div>
            <div style={{ fontSize: 11, color: T.muted }}>
              {recoveryRate ? `${recoveryRate}% recovered` : "—"}
            </div>
            <div style={{ fontSize: 11, color: T.muted }}>Cash {AED(mnCash)} · Bank {AED(mnBank)}</div>
          </div>
          <div style={{ flex: 1, padding: "14px 20px" }}>
            <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Outstanding</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: mnOutstanding > 0 ? T.a : T.g }}>
              {AED(mnOutstanding)}
            </div>
            <div style={{ fontSize: 11, color: T.muted }}>{unpaidCount} unpaid items</div>
          </div>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginBottom: 20 }}>
        {availableProperties.length > 0 && (
          <div style={{ ...s.card, borderLeft: `3px solid ${T.partial}`, gridColumn: "span 3", display: "flex", flexDirection: "column", gap: 0, padding: 0, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 20px", borderBottom: `1px solid ${T.bdr}`, flexWrap: "wrap", gap: 8 }}>
              <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", display: "flex", alignItems: "center", gap: 5 }}>
                <CreditCard size={11} color={T.partial}/>This Month's Receivables (Rent) — By Property
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <select
                  style={{ ...s.sel, width: 170, fontSize: 12 }}
                  value={propMonth}
                  onChange={e => setPropMonth(e.target.value)}
                  aria-label="Select month"
                >
                  {monthOptions.map(m => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
                <select
                  style={{ ...s.sel, width: 200, fontSize: 12 }}
                  value={selectedPropId ?? ""}
                  onChange={e => setReceivablesPropId(e.target.value)}
                >
                  {availableProperties.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: "flex" }}>
              <div style={{ flex: 1, padding: "14px 20px", borderRight: `1px solid ${T.bdr}` }}>
                <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Total Receivable</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: T.txt }}>{AED(propTotal)}</div>
                <div style={{ fontSize: 11, color: T.muted }}>{propMonth === curMon ? "Due this month" : "Due in selected month"}</div>
              </div>
              <div style={{ flex: 1, padding: "14px 20px", borderRight: `1px solid ${T.bdr}` }}>
                <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Collected</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: T.g }}>{AED(propColl)}</div>
                <div style={{ fontSize: 11, color: T.muted }}>
                  {propRecoveryRate ? `${propRecoveryRate}% recovered` : "—"}
                </div>
                <div style={{ fontSize: 11, color: T.muted }}>Cash {AED(propCash)} · Bank {AED(propBank)}</div>
              </div>
              <div style={{ flex: 1, padding: "14px 20px" }}>
                <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Outstanding</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: propOutstanding > 0 ? T.a : T.g }}>
                  {AED(propOutstanding)}
                </div>
                <div style={{ fontSize: 11, color: T.muted }}>{propUnpaidCount} unpaid items</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {canViewRevenue && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginBottom: 20 }}>
          <div style={{ ...s.card, borderLeft: `3px solid ${T.b}`, gridColumn: "span 3", display: "flex", flexDirection: "column", gap: 0, padding: 0, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 20px", borderBottom: `1px solid ${T.bdr}`, flexWrap: "wrap", gap: 8 }}>
              <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", display: "flex", alignItems: "center", gap: 5 }}>
                <Wallet size={11} color={T.b}/>Advance Summary — By Property
              </div>
              <select
                style={{ ...s.sel, width: 200, fontSize: 12 }}
                value={advEffectiveId}
                onChange={e => setAdvancePropId(e.target.value)}
              >
                {isSA && <option value="all">All Properties</option>}
                {availableProperties.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div style={{ display: "flex" }}>
              <div style={{ flex: 1, padding: "14px 20px", borderRight: `1px solid ${T.bdr}` }}>
                <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Advance</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: T.txt }}>{AED(advTotal)}</div>
                <div style={{ fontSize: 11, color: T.muted }}>Deposits received</div>
              </div>
              <div style={{ flex: 1, padding: "14px 20px", borderRight: `1px solid ${T.bdr}` }}>
                <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Advance Return</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: T.r }}>{AED(advReturn)}</div>
                <div style={{ fontSize: 11, color: T.muted }}>Deposits refunded</div>
              </div>
              <div style={{ flex: 1, padding: "14px 20px" }}>
                <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Net Amount</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: advNet > 0 ? T.b : T.g }}>{AED(advNet)}</div>
                <div style={{ fontSize: 11, color: T.muted }}>Advance − Advance Return</div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 20 }}>
        {monthlyRevenue.length > 0 && (
          <div style={s.card}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 16 }}>Revenue & Expenses Trend</div>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={monthlyRevenue}>
                <CartesianGrid strokeDasharray="3 3" stroke={T.bdr}/>
                <XAxis dataKey="m" tick={{ fontSize: 11, fill: T.muted }}/>
                <YAxis tick={{ fontSize: 11, fill: T.muted }} tickFormatter={v => `${v/1000}k`}/>
                <Tooltip {...TTP} formatter={v => AED(v)}/>
                <Legend wrapperStyle={{ fontSize: 11, color: T.muted }}/>
                <Bar dataKey="rev" name="Revenue" fill={T.gold} radius={[4,4,0,0]}/>
                <Bar dataKey="exp" name="Expenses" fill={T.r} radius={[4,4,0,0]}/>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {paymentStatusBreakdown.length > 0 && (
          <div style={s.card}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 16 }}>Payment Status Breakdown</div>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={paymentStatusBreakdown} cx="50%" cy="50%" outerRadius={80} dataKey="value" paddingAngle={3} label={({percent}) => `${(percent*100).toFixed(0)}%`} labelLine={false}>
                  {paymentStatusBreakdown.map((_, i) => <Cell key={i} fill={PC[i % PC.length]}/>)}
                </Pie>
                <Tooltip {...TTP} formatter={v => AED(v)}/>
                <Legend wrapperStyle={{ fontSize: 11, color: T.muted }}/>
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {portfolioBreakdown.length > 0 && (
        <div style={{ ...s.card, marginBottom: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Portfolio Breakdown</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 12 }}>
            {portfolioBreakdown.map(p => (
              <div key={p.name || p.group} style={{ background: T.bg, borderRadius: 8, padding: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{p.name || p.group}</div>
                <div style={{ fontSize: 11, color: T.muted }}>
                  <span style={{ color: T.g, fontWeight: 600 }}>{p.occ ?? 0}</span> occupied &middot; <span style={{ color: T.a, fontWeight: 600 }}>{p.vac ?? 0}</span> vacant
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {leavingSoon.length > 0 && (
        <div style={s.card}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Tenants Checking Out Soon (Next 15 Days)</div>
          <table style={s.tbl}>
            <thead>
              <tr>
                <th style={s.th}>Tenant</th>
                <th style={s.th}>Property / Room</th>
                <th style={s.th}>Check-Out</th>
                <th style={s.th}>Days Left</th>
              </tr>
            </thead>
            <tbody>
              {leavingSoon.map(t => (
                <tr key={t.id}>
                  <td style={s.td}><div style={{ fontWeight: 600 }}>{t.name}</div><div style={{ fontSize: 10, color: T.muted }}>{t.ph}</div></td>
                  <td style={s.td}><div style={{ fontSize: 12 }}>{t.propName}</div><div style={{ fontSize: 10, color: T.muted }}>Rm {t.roomNo}</div></td>
                  <td style={{ ...s.td, fontSize: 12 }}>{fmt(t.co)}</td>
                  <td style={s.td}><span style={{ ...s.pill, background: `${T.r}22`, color: T.r }}>{t.daysLeft === 0 ? "Today" : `${t.daysLeft}d`}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
