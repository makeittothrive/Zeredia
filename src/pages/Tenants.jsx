import { useState } from 'react';
import { Search, UserPlus, Users, LogOut, ArrowRightLeft, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { AED, fmt, currentMonthRange } from '../utils/helpers.js';
import { Badge, RD, EmptyState, CheckoutDialog } from '../components/UI.jsx';
import { can } from '../utils/permissions.js';

export default function Tenants({ tens = [], rooms = [], properties = [], user, meta, setMod, onCheckout }) {
  const canAdd = can(user, 'tenants.create');
  // Check Out is available to Admin AND Staff for their own property (user
  // guide s9/s15) - unlike full tenant edits, so it gets its own permission
  // key rather than piggybacking on 'tenant.update' (admin-only). The
  // backend scopes staff to their own property's tenants regardless, so
  // defaulting to true here just shows the button; it can't widen access.
  const canCheckout = can(user, 'tenants.checkout');
  const canShift = can(user, 'tenants.shift_room');
  const canViewFinancials = can(user, 'tenant_financials.view');

  const [q, setQ] = useState("");
  const [coTenant, setCoTenant] = useState(null); // tenant pending check-out dialog
  // Sorting: default is by room (property, then room number). Click a column heading to sort by it.
  const [sortKey, setSortKey] = useState("room");
  const [sortDir, setSortDir] = useState("asc");
  const [fp, setFp] = useState(user?.prop || "all");
  // Default filter value is backend-provided
  const [sf, setSf] = useState(meta?.defaults?.tenantFilter || "all");
  // Check-in date range, starting on the current month (same as Expenses etc.)
  const [fromF, setFromF] = useState(() => currentMonthRange().from);
  const [toF, setToF] = useState(() => currentMonthRange().to);

  const statusOptions = [
    { id: "all", label: "All Status" },
    ...(meta?.tenantStatuses || []).filter(opt => (opt.id ?? opt.value) !== "checked_out")
  ];

  // Checked-out tenants live on the History page, so they are hidden here.
  const isCheckedOut = t => t.st === "checked_out" || t.displayStatus === "checked_out";
  const scoped = user?.prop ? tens.filter(t => t.p === user.prop) : tens;
  const base = scoped.filter(t => !isCheckedOut(t));
  const disp = base.filter(t => {
    const matchesStatus = sf === "all" || t.st === sf || t.displayStatus === sf;
    const matchesProp = fp === "all" || t.p === fp;
    const matchesQuery = !q || (t.name || "").toLowerCase().includes(q.toLowerCase()) || (t.ph || "").includes(q);
    const ci = String(t.ci || "").slice(0, 10);
    // Active tenants are listed whatever their check-in date (someone who checked in
    // last month or earlier is still living here), as long as they checked in on or
    // before the "to" date. The "from" date only narrows the other statuses.
    const isActive = t.st === "active" || t.displayStatus === "active";
    const beforeTo = !toF || (ci && ci <= toF);
    const matchesDate = isActive ? beforeTo : ((!fromF || (ci && ci >= fromF)) && beforeTo);
    return matchesStatus && matchesProp && matchesQuery && matchesDate;
  });

  // Natural compare so room 2 comes before room 10 and "101" before "101A".
  const natCmp = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), undefined, { numeric: true, sensitivity: "base" });
  const roomNoOf = t => rooms.find(r => r.id === t.room)?.no || t.roomNo || "";
  const propNameOf = t => properties.find(p => p.id === t.p)?.name || t.propertyName || "";
  const sortFns = {
    tenant: (a, b) => natCmp(a.name, b.name),
    mobile: (a, b) => natCmp(a.ph, b.ph),
    room: (a, b) => natCmp(propNameOf(a), propNameOf(b)) || natCmp(roomNoOf(a), roomNoOf(b)),
    checkin: (a, b) => natCmp(String(a.ci || "").slice(0, 10), String(b.ci || "").slice(0, 10)),
    checkout: (a, b) => {
      // Tenants with no check-out date always sink to the bottom.
      const x = String(a.co || "").slice(0, 10), y = String(b.co || "").slice(0, 10);
      if (!x && !y) return 0;
      if (!x) return 1;
      if (!y) return -1;
      return natCmp(x, y);
    },
    broker: (a, b) => natCmp(a.broker, b.broker),
    advance: (a, b) => (a.advRecv || 0) - (b.advRecv || 0),
    advret: (a, b) => (a.advRet || 0) - (b.advRet || 0),
    status: (a, b) => natCmp(a.displayStatus || a.st, b.displayStatus || b.st),
  };
  const sorted = [...disp].sort((a, b) => {
    const cmp = (sortFns[sortKey] || sortFns.room)(a, b);
    // Tie-breaker: room, then name, so the order is always stable.
    const res = cmp || sortFns.room(a, b) || natCmp(a.name, b.name);
    return sortDir === "asc" ? res : -res;
  });
  const toggleSort = key => {
    if (sortKey === key) setSortDir(d => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  };

  // Counts follow every filter on the page (property, status, date range, search),
  // so they always match the rows in the list below.
  const activeCount = disp.filter(t => t.st === "active").length;
  const pendingCount = disp.filter(t => t.st === "pending_approval").length;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Tenants</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: "4px 0 0" }}>
            {activeCount} active &middot; {pendingCount} pending
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {!user?.prop && (
            <select style={{ ...s.sel, width: 170 }} value={fp} onChange={e => setFp(e.target.value)}>
              <option value="all">All Properties</option>
              {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <select style={{ ...s.sel, width: 140 }} value={sf} onChange={e => setSf(e.target.value)}>
            {statusOptions.map(opt => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
          <input type="date" style={{ ...s.sel, width: 140 }} value={fromF} onChange={e => setFromF(e.target.value)} title="Check-in from"/>
          <span style={{ fontSize: 11, color: T.muted, alignSelf: "center" }}>to</span>
          <input type="date" style={{ ...s.sel, width: 140 }} value={toF} onChange={e => setToF(e.target.value)} title="Check-in to"/>
          {(fromF || toF) && (
            <button onClick={() => { setFromF(""); setToF(""); }} style={{ ...s.btn, padding: "6px 10px", fontSize: 11, background: "rgba(0,0,0,0.05)", color: T.muted }}>
              Clear dates
            </button>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: T.cbg, border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "6px 12px" }}>
            <Search size={13} color={T.muted}/>
            <input
              placeholder="Search…"
              value={q}
              onChange={e => setQ(e.target.value)}
              style={{ background: "none", border: "none", outline: "none", color: T.txt, fontSize: 13, width: 160 }}
            />
          </div>
          {canAdd && (
            <button onClick={() => setMod("addTenant")} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}>
              <UserPlus size={13}/>Add Tenant
            </button>
          )}
        </div>
      </div>

      {disp.length === 0 ? (
        <EmptyState icon={Users} msg="No tenants found." sub="No records match the current filter and search."/>
      ) : (
        <div style={s.card}>
          <table style={s.tbl}>
            <thead>
              <tr>
                {[
                  { key: "tenant", label: "Tenant" },
                  { key: "mobile", label: "Mobile" },
                  { key: "room", label: "Property / Room" },
                  { key: "checkin", label: "Check-In" },
                  { key: "checkout", label: "Check-Out" },
                  { key: "broker", label: "Broker" },
                  canViewFinancials ? { key: "advance", label: "Advance" } : { label: "—" },
                  canViewFinancials ? { key: "advret", label: "Advance Return" } : { label: "—" },
                  { key: "status", label: "Status" },
                  ...((canCheckout || canShift) ? [{ label: "Action" }] : []),
                ].map(h => {
                  if (!h.key) return <th key={h.label} style={s.th}>{h.label}</th>;
                  const on = sortKey === h.key;
                  const Icon = on ? (sortDir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
                  return (
                    <th
                      key={h.key}
                      onClick={() => toggleSort(h.key)}
                      title={`Sort by ${h.label}`}
                      aria-sort={on ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                      style={{ ...s.th, cursor: "pointer", userSelect: "none", whiteSpace: "nowrap", color: on ? T.gold : T.muted }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        {h.label}
                        <Icon size={11} style={{ opacity: on ? 1 : 0.4 }}/>
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sorted.map(t => {
                const room = rooms.find(r => r.id === t.room);
                const prop = properties.find(p => p.id === t.p);
                const statusValue = t.displayStatus || t.st;

                return (
                  <tr
                    key={t.id}
                    onClick={() => setMod("tenantDetail", t)}
                    style={{ cursor: "pointer", opacity: t.st === "checked_out" ? 0.6 : 1 }}
                    onMouseEnter={e => e.currentTarget.style.background = "rgba(25,103,253,0.05)"}
                    onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                  >
                    <td style={s.td}>
                      <div style={{ fontWeight: 600 }}>{t.full_name}</div>
                    </td>
                    <td style={{ ...s.td, fontSize: 12, whiteSpace: "nowrap" }}>{t.ph || "—"}</td>
                    <td style={s.td}>
                      <div style={{ fontSize: 12, fontWeight: 500 }}>{prop?.name || t.propertyName}</div>
                      <div style={{ fontSize: 11, color: T.muted }}>Rm {room?.no || t.roomNo} &middot; {room?.type || t.roomType}</div>
                    </td>
                    <td style={{ ...s.td, fontSize: 12 }}>{fmt(t.ci)}</td>
                    <td style={{ ...s.td, fontSize: 12 }}>{fmt(t.co)}</td>
                    <td style={{ ...s.td, fontSize: 11, color: t.broker ? T.dim : T.muted }}>{t.broker || "—"}</td>
                    <td style={{ ...s.td, fontWeight: 700, color: T.gold, fontSize: 13 }}>
                      {canViewFinancials ? (
                        <>
                          {t.advRecv > 0 ? AED(t.advRecv) : ""}
                          {t.advPend > 0 && (
                            <div><span style={{ ...s.pill, background: `${T.a}22`, color: T.a }}>Pending</span></div>
                          )}
                        </>
                      ) : <RD/>}
                    </td>
                    <td style={{ ...s.td, fontWeight: 700, fontSize: 13, color: t.advRet > 0 ? T.r : T.muted }}>
                      {canViewFinancials ? (t.advRet > 0 ? AED(t.advRet) : "—") : <RD/>}
                    </td>
                    <td style={s.td}><Badge v={statusValue}/></td>
                      {(canCheckout || canShift) && (
                        <td style={s.td}>
                          {t.st === "active" && (
                            <div style={{ display: "inline-flex", gap: 6 }}>
                              {canShift && (
                                <button
                                onClick={e => {
                                  e.stopPropagation();
                                  setMod?.("shiftRoom", t);
                                }}
                                style={{ ...s.btn, background: `${T.gold}18`, color: T.gold, padding: "5px 9px", fontSize: 11, display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}
                              >
                                <ArrowRightLeft size={11}/>Shift Room
                              </button>
                              )}
                              {canCheckout && (
                                <button
                                onClick={e => {
                                  e.stopPropagation();
                                  setCoTenant(t);
                                }}
                                style={{ ...s.btn, background: `${T.r}18`, color: T.r, padding: "5px 9px", fontSize: 11, display: "inline-flex", alignItems: "center", gap: 4 }}
                              >
                                <LogOut size={11}/>Checkout
                              </button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <CheckoutDialog
        tenant={coTenant}
        onCancel={() => setCoTenant(null)}
        onConfirm={() => { const id = coTenant.id; setCoTenant(null); onCheckout?.(id); }}
      />
    </div>
  );
}