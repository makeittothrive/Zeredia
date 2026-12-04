import { useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Receipt, ArrowDownLeft, TrendingUp, Plus, Trash2 } from 'lucide-react';
import { T, s, PC, TTP } from '../utils/theme.js';
import { AED, fmt, currentMonthRange } from '../utils/helpers.js';
import { St, MethodTag, EmptyState } from '../components/UI.jsx';
import { can } from '../utils/permissions.js';

export default function Expenses({ exps = [], properties = [], user, meta, setMod, onDelete }) {
  // Both roles can add expenses now - staff are scoped to their own
  // property server-side (ExpenseViewSet/serializer), same as Receivables.
  const canAdd = can(user, 'expenses.create');
  // Delete is Admin-only (user guide s11/s15) - the backend also enforces
  // this (ExpenseViewSet.get_permissions), this just keeps the button
  // hidden from staff who'd get a 403 anyway.
  const canDelete = can(user, 'expenses.delete');
  const [fp, setFp] = useState(user?.prop || "all");
  const [fc, setFc] = useState("all");
  // Defaults to the full current calendar month (1st through the last day),
  // not just "up to today" - Clear dates below still empties it entirely.
  const [fromF, setFromF] = useState(() => currentMonthRange().from);
  const [toF, setToF] = useState(() => currentMonthRange().to);
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (ex) => {
    const isBrokerCommission = ex.cat === "Broker Commission";
    const msg = isBrokerCommission
      ? "This is an auto-generated Broker Commission expense - deleting it will also remove the matching broker payment. Continue?"
      : "Delete this expense? This cannot be undone.";
    if (!window.confirm(msg)) return;
    setDeletingId(ex.id);
    try {
      await onDelete?.(ex.id);
    } finally {
      setDeletingId(null);
    }
  };

  const categoryOptions = [
    { id: "all", label: "All Categories" },
    ...(meta?.expenseCategories || [])
  ];

  const categoryColors = (meta?.expenseCategories || []).reduce((acc, c) => {
    acc[c.label || c.id] = c.color;
    return acc;
  }, {});

  const raw = exps.filter(e =>
    (fp === "all" || e.p === fp || e.isCommonExpense || e.cat === "Common Expense") &&
    (fc === "all" || e.cat === fc) &&
    (!fromF || (e.date && e.date >= fromF)) &&
    (!toF || (e.date && e.date <= toF))
  );

  // Use backend-calculated effective amount or share
  const disp = raw.map(e => ({
    ...e,
    displayAmt: e.allocatedAmt ?? e.amt,
    displayDesc: e.shareNote ? `${e.desc} (${e.shareNote})` : e.desc
  }));

  // Bank expenses stay out of every figure until an admin approves them
  // (Reconciliation page). They are still listed below, tagged "Pending approval".
  const isPendingExp = e => e.approval_status === "pending";
  const counted = disp.filter(e => !isPendingExp(e));

  const total = counted.filter(e => !e.isAdvanceReturn && e.cat !== "Advance Return").reduce((a, e) => a + (e.displayAmt || 0), 0);
  const advR  = counted.filter(e => e.isAdvanceReturn || e.cat === "Advance Return").reduce((a, e) => a + (e.displayAmt || 0), 0);

  const byCat = {};
  counted.forEach(e => {
    byCat[e.cat] = (byCat[e.cat] || 0) + (e.displayAmt || 0);
  });
  const pieD = Object.entries(byCat).map(([n, v]) => ({ name: n, value: v }));

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Expenses</h1>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end" }}>
          {!user?.prop && (
            <select style={{ ...s.sel, width: 180 }} value={fp} onChange={e => setFp(e.target.value)}>
              <option value="all">All Properties</option>
              {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <select style={{ ...s.sel, width: 160 }} value={fc} onChange={e => setFc(e.target.value)}>
            {categoryOptions.map(opt => (
              <option key={opt.id} value={opt.label || opt.id}>{opt.label}</option>
            ))}
          </select>
          <input type="date" style={{ ...s.sel, width: 140 }} value={fromF} onChange={e => setFromF(e.target.value)} title="From date"/>
          <span style={{ fontSize: 11, color: T.muted, alignSelf: "center" }}>to</span>
          <input type="date" style={{ ...s.sel, width: 140 }} value={toF} onChange={e => setToF(e.target.value)} title="To date"/>
          {(fromF || toF) && (
            <button onClick={() => { setFromF(""); setToF(""); }} style={{ ...s.btn, padding: "6px 10px", fontSize: 11, background: "rgba(0,0,0,0.05)", color: T.muted }}>
              Clear dates
            </button>
          )}
          {canAdd && (
            <button onClick={() => setMod("addExpense")} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}>
              <Plus size={13}/>Add Expense
            </button>
          )}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginBottom: 20 }}>
        <St icon={Receipt} label="Operational" value={AED(total)} sub="Utilities, maintenance, cleaning etc." col={T.r}/>
        <St icon={ArrowDownLeft} label="Advance Returns" value={AED(advR)} sub="Refunded deposits" col="#EC4899"/>
        <St icon={TrendingUp} label="Total Outflow" value={AED(total + advR)} col={T.a}/>
      </div>

      {disp.length === 0 ? (
        <EmptyState icon={Receipt} msg="No expenses found matching the selected criteria." sub="Expenses logged for properties will appear here."/>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 20 }}>
            <div style={s.card}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14 }}>Category Outflows</div>
              {Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => (
                <div key={cat} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 10, height: 10, borderRadius: 2, background: categoryColors[cat] || T.gold }}/>
                    <span style={{ fontSize: 13 }}>{cat}</span>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{AED(amt)}</span>
                </div>
              ))}
            </div>
            <div style={s.card}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14 }}>Expense Distribution</div>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={pieD} cx="50%" cy="50%" outerRadius={80} dataKey="value" paddingAngle={3} label={({percent}) => `${(percent*100).toFixed(0)}%`} labelLine={false}>
                    {pieD.map((_, i) => <Cell key={i} fill={PC[i % PC.length]}/>)}
                  </Pie>
                  <Tooltip {...TTP} formatter={v => AED(v)}/>
                  <Legend wrapperStyle={{ fontSize: 10, color: T.muted }}/>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div style={s.card}>
            <table style={s.tbl}>
              <thead>
                <tr>
                  {["Date", "Property", "Category", "Method", "Description", "Vendor", "Amount", ...(canDelete ? [""] : [])].map(h => (
                    <th key={h} style={s.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...disp].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)).map(ex => {
                  const prop = properties.find(p => p.id === ex.p);
                  const isAR = ex.isAdvanceReturn || ex.cat === "Advance Return";
                  const cc = categoryColors[ex.cat] || T.gold;

                  return (
                    <tr key={ex.id}>
                      <td style={{ ...s.td, fontSize: 12 }}>{fmt(ex.date)}</td>
                      <td style={{ ...s.td, fontSize: 12 }}>
                        {prop ? prop.name : <span style={{ color: T.partial }}>All Properties</span>}
                      </td>
                      <td style={s.td}>
                        <span style={{ ...s.pill, background: `${cc}22`, color: cc }}>{ex.cat}</span>
                        {isPendingExp(ex) && (
                          <span style={{ ...s.pill, background: `${T.a}22`, color: T.a, marginLeft: 6 }}>Pending approval</span>
                        )}
                      </td>
                      <td style={s.td}><MethodTag m={ex.method}/></td>
                      <td style={{ ...s.td, fontSize: 12 }}>{ex.displayDesc || ex.desc}</td>
                      <td style={{ ...s.td, fontSize: 11, color: T.muted }}>{ex.vendor || "—"}</td>
                      <td style={{ ...s.td, fontWeight: 700, color: isPendingExp(ex) ? T.muted : isAR ? "#EC4899" : T.r, fontSize: 13, opacity: isPendingExp(ex) ? 0.6 : 1 }}>
                        {isAR ? "− " : ""}{AED(ex.displayAmt)}
                      </td>
                      {canDelete && (
                        <td style={s.td}>
                          <button
                            onClick={() => handleDelete(ex)}
                            disabled={deletingId === ex.id}
                            style={{ ...s.btn, padding: "4px 8px", background: `${T.r}15`, color: T.r }}
                            title="Delete expense"
                          >
                            <Trash2 size={13}/>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
