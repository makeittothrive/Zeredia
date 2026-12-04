import { useState, useEffect, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { TrendingUp, Receipt, ShieldCheck, ArrowDownLeft, Calendar, CreditCard, BarChart3, Wallet, Landmark, ShieldAlert } from 'lucide-react';
import { T, s, TTP } from '../utils/theme.js';
import { AED, fmt } from '../utils/helpers.js';
import { St, Spinner, ErrorMsg, EmptyState } from '../components/UI.jsx';
import * as api from '../api/index.js';
import { can } from '../utils/permissions.js';

export default function Reports({ properties = [], user }) {
  const canViewReports = can(user, 'reports.view');
  // No default date range: an empty from/to means "all time". The admin can
  // pick a range and press Apply (or clear the dates to go back to all time).
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [propF, setPropF] = useState(user?.prop || "all");

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getReportRange({
        from: from || undefined,
        to: to || undefined,
        property: propF === "all" ? undefined : propF
      });
      setReport(data);
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to load financial reports.");
    } finally {
      setLoading(false);
    }
  }, [from, to, propF]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const applyRange = () => {
    setFrom(fromInput);
    setTo(toInput);
  };

  const onRangeKeyDown = e => {
    if (e.key === "Enter") applyRange();
  };

  const rangeDirty = fromInput !== from || toInput !== to;

  if (!canViewReports) {
    return <EmptyState icon={ShieldAlert} color={T.a} msg="Access Restricted" sub="You do not have permission to view financial reports."/>;
  }

  const summary = report?.summary || {};
  const dateRange = report?.dateRange || {};
  const propertyTable = report?.propertyTable || [];
  const propertyChart = report?.propertyChart || [];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Reports</h1>
          {user?.prop && (
            <p style={{ fontSize: 13, color: T.muted, margin: "4px 0 0" }}>
              Showing data for assigned property only
            </p>
          )}
        </div>
        {!user?.prop && (
          <select style={{ ...s.sel, width: 200 }} value={propF} onChange={e => setPropF(e.target.value)}>
            <option value="all">All Properties</option>
            {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
      </div>

      {loading && <Spinner/>}
      {!loading && error && <ErrorMsg msg={error} onRetry={fetchReport}/>}

      {!loading && !error && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 20 }}>
            <St
              icon={TrendingUp}
              label="Occupancy Rate"
              value={`${summary.occupancyRate ?? 0}%`}
              sub={`${summary.occupiedRooms ?? 0}/${summary.totalRooms ?? 0} rooms`}
              col={T.g}
            />
            <St
              icon={Receipt}
              label="Net Income"
              value={AED(summary.netIncome)}
              sub="Revenue − Operating Expenses"
              col={T.gold}
            />
            <St
              icon={ShieldCheck}
              label="Advance Held"
              value={AED(summary.advanceHeld)}
              sub="Security deposits"
              col={T.b}
            />
            <St
              icon={ArrowDownLeft}
              label="Advance Returns"
              value={AED(summary.advanceReturns)}
              sub="Refunded"
              col="#EC4899"
            />
          </div>

          <div style={{ ...s.card, marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
              <Calendar size={15} color={T.gold}/>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Date Range Filter</span>
              <input style={{ ...s.inp, width: 150 }} type="date" value={fromInput} onChange={e => setFromInput(e.target.value)} onKeyDown={onRangeKeyDown}/>
              <span style={{ fontSize: 11, color: T.muted }}>to</span>
              <input style={{ ...s.inp, width: 150 }} type="date" value={toInput} onChange={e => setToInput(e.target.value)} onKeyDown={onRangeKeyDown}/>
              <button
                onClick={applyRange}
                disabled={loading || !rangeDirty}
                style={{ ...s.btn, background: rangeDirty ? T.gold : "rgba(0,0,0,0.06)", color: rangeDirty ? "#FFF" : T.muted, padding: "6px 14px", fontSize: 12 }}
              >
                Apply
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 12, marginBottom: 16 }}>
              {[
                ["Cash Received", AED(dateRange.cashIncome), T.g, Wallet],
                ["Bank Received", AED(dateRange.bankIncome), T.b, Landmark],
                ["Total Income", AED(dateRange.totalIncome), T.gold, TrendingUp],
                ["Expenses", AED(dateRange.totalExpenses), T.r, Receipt],
                ["Net", AED(dateRange.netPeriod), (dateRange.netPeriod || 0) >= 0 ? T.g : T.r, BarChart3]
              ].map(([l, v, c, Icon]) => (
                <div key={l} style={{ background: T.bg, borderRadius: 10, padding: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 5 }}>
                    <Icon size={12} color={c}/>
                    <span style={{ fontSize: 10, color: T.muted }}>{l}</span>
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: c }}>{v}</div>
                </div>
              ))}
            </div>

            {dateRange.receivablesDue && (
              <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 14 }}>
                <div style={{ fontSize: 11, color: T.partial, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
                  <CreditCard size={12}/>Receivables Due in Period ({from || to ? `${from ? fmt(from) : "Beginning"} – ${to ? fmt(to) : "Latest"}` : "All Time"})
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 10, color: T.muted }}>Total Due</div>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{AED(dateRange.receivablesDue.total)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: T.muted }}>Collected</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: T.g }}>{AED(dateRange.receivablesDue.collected)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: T.muted }}>Pending Balance</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: (dateRange.receivablesDue.balance || 0) > 0 ? T.a : T.g }}>
                      {AED(dateRange.receivablesDue.balance)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {propertyTable.length > 0 && (
            <div style={{ ...s.card, marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14 }}>Property Financial Breakdown</div>
              <table style={s.tbl}>
                <thead>
                  <tr>
                    {["Property", "Cash In", "Bank In", "Total In", "Expenses", "Net"].map(h => (
                      <th key={h} style={s.th}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {propertyTable.map(row => (
                    <tr key={row.name}>
                      <td style={{ ...s.td, fontWeight: 600 }}>{row.name}</td>
                      <td style={{ ...s.td, color: T.g }}>{AED(row.cash)}</td>
                      <td style={{ ...s.td, color: T.b }}>{AED(row.bank)}</td>
                      <td style={{ ...s.td, fontWeight: 600 }}>{AED(row.income)}</td>
                      <td style={{ ...s.td, color: T.r }}>{AED(row.exp)}</td>
                      <td style={{ ...s.td, fontWeight: 700, color: (row.net || 0) >= 0 ? T.g : T.r }}>
                        {AED(row.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {propertyChart.length > 0 && (
            <div style={s.card}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14 }}>Net Income by Property</div>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={propertyChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke={T.bdr}/>
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: T.muted }}/>
                  <YAxis tick={{ fontSize: 11, fill: T.muted }} tickFormatter={v => `${v/1000}k`}/>
                  <Tooltip {...TTP} formatter={v => AED(v)}/>
                  <Bar dataKey="income" name="Net Income" fill={T.gold} radius={[4,4,0,0]}/>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}
    </div>
  );
}