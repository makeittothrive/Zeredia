import { useState, useEffect, useCallback, useRef } from 'react';
import { CheckCircle, Clock, AlertCircle, Tag, DoorOpen, Plus, CreditCard, Search, Download, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { AED, fmt, currentMonthRange } from '../utils/helpers.js';
import { Badge, St, MethodTag, Spinner, ErrorMsg, EmptyState, DeleteBtn } from '../components/UI.jsx';
import * as api from '../api/index.js';
import { can } from '../utils/permissions.js';

export default function Receivables({ pays = [], tens = [], rooms = [], properties = [], customIncome = [], user, meta, setMod, onDeletePayment, onDeleteCustomIncome, onSyncPaymentsThrough, payError, onRetryPayments }) {
  const [typeF, setTypeF] = useState("all");
  const [stF, setStF] = useState("all");
  const [propF, setPropF] = useState("all");
  const [methodF, setMethodF] = useState("all");
  // Defaults to the full current calendar month (1st through the last day),
  // not just "up to today" - Clear dates below still empties it entirely.
  const [fromF, setFromF] = useState(() => currentMonthRange().from);
  const [toF, setToF] = useState(() => currentMonthRange().to);
  const [tenSearch, setTenSearch] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  // Table sort: defaults to Room (ascending). Click a column heading to sort
  // by it; click again to flip between ascending and descending.
  const [sortKey, setSortKey] = useState("room");
  const [sortDir, setSortDir] = useState("asc");

  // Rent for an open-ended (no check-out yet) tenant is normally only
  // generated up through today. If the admin filters "to" a future date,
  // extend the schedule out to that date too, so the still-in-progress /
  // upcoming full months due by then show up and can be paid in advance.
  const syncedThroughRef = useRef(null);
  useEffect(() => {
    if (!toF || !onSyncPaymentsThrough) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    if (toF <= todayIso) return;
    if (syncedThroughRef.current === toF) return;
    syncedThroughRef.current = toF;
    onSyncPaymentsThrough(toF);
  }, [toF, onSyncPaymentsThrough]);

  // Delete is Admin-only (user guide s10/s15). The backend also enforces
  // both documented safeguards itself: a rent/advance invoice that
  // already has a payment recorded against it can't be deleted
  // (PaymentViewSet.destroy), and it's just a plain delete for custom
  // income - the "will lower Net Income" warning is a frontend-only
  // confirm since the backend has no way to know it's already been seen.
  const canDelete = can(user, 'receivables.delete');
  const canRecord = can(user, 'receivables.record_payment');
  const canCreateIncome = can(user, 'receivables.create');

  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState(null);

  const fetchSummary = useCallback(async () => {
    setLoadingSummary(true);
    setSummaryError(null);
    try {
      const data = await api.getReceivablesSummary();
      setSummary(data);
    } catch {
      // Backend may return summary or allow client display of precomputed record fields
      setSummary(null);
      setSummaryError("Could not load summary figures.");
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  // NOTE: the unfiltered summary is no longer fetched on mount. Its snake_case
  // fields are never read below (the cards use the range total or row-based
  // fallbacks), and it forced a full all-time scan on every page open.

  // Total Collected for the selected date range, by the date the money was
  // RECEIVED (payment date) rather than the invoice's due date. Calculated by
  // the backend (same basis as the Reports page). Tagged with the range it was
  // fetched for, so a stale answer is never shown against a different range.
  const [rangeCollected, setRangeCollected] = useState(null);
  const [rangeFailed, setRangeFailed] = useState(false);
  // Re-fetch only when the money actually changes, not on every `pays` array
  // replacement (each refresh creates a new array even if nothing changed).
  const payFingerprint = pays.reduce(
    (a, p) => a + (Number(p.approvedCollected) || 0) + (p.transactions?.length || 0), 0
  );
  useEffect(() => {
    if (!fromF && !toF) { setRangeCollected(null); return; }
    let cancelled = false;
    const params = {};
    if (fromF) params.from = fromF;
    if (toF) params.to = toF;
    api.getReceivablesSummary(params)
      .then(d => {
        if (cancelled) return;
        const v = d?.total_collected_in_range;
        setRangeCollected(v == null ? null : { key: `${fromF}|${toF}`, value: Number(v) });
        setRangeFailed(v == null);
      })
      .catch(() => { if (!cancelled) { setRangeCollected(null); setRangeFailed(true); } });
    return () => { cancelled = true; };
  }, [fromF, toF, payFingerprint, customIncome.length]);

  // Options driven by backend metadata
  const typeOptions = [
    { id: "all", label: "All Types" },
    ...(meta?.receivableTypes || [
      { id: "rent", label: "Rent" },
      { id: "advance", label: "Advance" }
    ]),
    // Everything except rent and advance (custom income entries)
    { id: "custom", label: "Others" }
  ];

  // Receivables = money still owed, so fully-paid rent/advance invoices are
  // excluded from this list entirely (see filteredRows below) - paid history
  // lives on the tenant's own history view instead. "Paid" is dropped from
  // this dropdown since selecting it would always show nothing here.
  const statusOptions = [
    { id: "all", label: "All Status" },
    ...(meta?.paymentStatuses || []).filter(opt => opt.id !== "paid")
  ];

  const methodOptions = [
    { id: "all", label: "All" },
    ...(meta?.paymentMethods || [
      { id: "cash", label: "Cash" },
      { id: "bank", label: "Bank" }
    ])
  ];

  // Map rows directly from backend-computed attributes
  const rentRows = pays.map(p => ({
    id: p.id,
    type: p.type || (String(p.id).startsWith("adv-") ? "advance" : "rent"),
    status: p.status || "pending",
    // Only admin-approved money counts; bank payments awaiting approval are shown separately.
    collected: p.approvedCollected ?? (p.transactions || []).filter(t => t.approval_status !== "pending").reduce((a, t) => a + (t.amt || 0), 0),
    balance: p.approvedBalance ?? p.balance ?? (p.amt - ((p.transactions || []).filter(t => t.approval_status !== "pending").reduce((a, t) => a + (t.amt || 0), 0))),
    pendingAmt: p.pendingAmt ?? 0,
    // Bad debt: approved = written off (already out of `balance`); pending = awaiting admin approval.
    badDebtAmt: p.badDebtAmt ?? 0,
    pendingBadDebt: p.pendingBadDebt ?? 0,
    amt: p.amt,
    due: p.due,
    per: p.per,
    ten: p.ten,
    room: p.room,
    p: p.p,
    transactions: p.transactions || [],
    note: p.note
  }));

  const custRows = customIncome.map(c => ({
    id: c.id,
    type: "custom",
    status: "paid",
    collected: c.isPending ? 0 : c.amt,
    balance: 0,
    pendingAmt: c.isPending ? c.amt : 0,
    amt: c.amt,
    due: c.date,
    per: c.cat,
    ten: null,
    room: null,
    p: c.p,
    transactions: [{ id: "tx-" + c.id, amt: c.amt, method: c.method, date: c.date }],
    note: c.note
  }));

  const matchesMethod = (row) => {
    if (methodF === "all") return true;
    return (row.transactions || []).some(tx => tx.method === methodF);
  };

  const matchesTenant = (row) => {
    const q = tenSearch.trim().toLowerCase();
    if (!q) return true;
    const tenName = row.ten ? (tens.find(t => t.id === row.ten)?.full_name || "") : "";
    const noteText = row.note || "";
    return tenName.toLowerCase().includes(q) || noteText.toLowerCase().includes(q);
  };

  const handleDelete = async (row) => {
    if (row.type === "custom") {
      if (!window.confirm(
        "This is recorded income - deleting it will lower Total Income and Net Income for that period. Continue?"
      )) return;
    } else {
      if (!window.confirm("Delete this receivable? This cannot be undone.")) return;
    }
    setDeletingId(row.id);
    try {
      if (row.type === "custom") {
        await onDeleteCustomIncome?.(row.id);
      } else {
        await onDeletePayment?.(row.id);
      }
    } catch {
      // error surfaced via the App-level actionError banner (e.g. the
      // backend's 400 when a rent/advance invoice already has a payment
      // recorded against it - "reverse the payments first")
    } finally {
      setDeletingId(null);
    }
  };

  const csvCell = (v) => {
    const str = String(v ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };

  const handleExport = () => {
    const headers = ["Type", "Tenant / Note", "Property / Room", "Period / Category", "Due Amount", "Collected", "Balance", "Date", "Status"];
    const rows = sortedAll.map(row => {
      const ten = row.ten ? tens.find(t => t.id === row.ten) : null;
      const room = row.room ? rooms.find(r => r.id === row.room) : null;
      const prop = properties.find(p => p.id === row.p);
      return [
        row.type === "advance" ? "Advance" : row.type === "custom" ? "Custom" : "Rent",
        ten?.full_name || row.note || "—",
        (prop?.name || "Company-wide") + (room ? ` / Rm ${room.no}` : ""),
        row.per || "",
        row.amt,
        row.collected,
        row.balance,
        row.due || "",
        row.status
      ];
    });
    const csv = [headers, ...rows].map(r => r.map(csvCell).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `receivables_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Only due/unpaid invoices belong in a receivables list - a rent or
  // advance invoice that's fully paid is no longer "receivable" and is
  // dropped here regardless of the status filter. Custom income rows are
  // always "paid" by definition (they're a record of money already
  // received, not an invoice), so that exclusion doesn't apply to them.
  const filteredRows = [...rentRows, ...custRows].filter(e =>
    (e.type === "custom" || e.status !== "paid") &&
    (typeF === "all" || e.type === typeF) &&
    (stF === "all" || e.status === stF) &&
    (propF === "all" || e.p === propF) &&
    // Unpaid rent/advance carries forward: an invoice due before the "from" date
    // (e.g. October rent + advance, viewed in November) is still owed, so only the
    // "to" date limits it. Custom income is a dated record, so it keeps the full range.
    (e.type !== "custom" || !fromF || (e.due && e.due >= fromF)) &&
    (!toF || (e.due && e.due <= toF)) &&
    matchesMethod(e) &&
    matchesTenant(e)
  );

  // Fold every not-yet-fully-paid rent (or advance) period owed by the same
  // tenant into one display row, so a tenant who's behind on several
  // months' rent shows as a single "N periods due" line instead of one row
  // per month. Nothing about the underlying data changes - each period is
  // still its own Payment record, still keeps its own due date/amount, and
  // paying against it (via RecordTenantRentModal) still posts the
  // transaction against that exact month, leaving any other month
  // untouched. Paid rows, and custom income, are never grouped.
  const groupKeyOf = (row) =>
    (row.type === "rent" || row.type === "advance") && row.status !== "paid"
      ? `${row.type}-${row.ten}`
      : `single-${row.id}`;

  const groupOrder = [];
  const groupsByKey = new Map();
  for (const row of filteredRows) {
    const key = groupKeyOf(row);
    if (!groupsByKey.has(key)) {
      groupsByKey.set(key, []);
      groupOrder.push(key);
    }
    groupsByKey.get(key).push(row);
  }

  const all = groupOrder.map(key => {
    const items = groupsByKey.get(key);
    if (items.length === 1) return items[0];

    const sorted = [...items].sort((a, b) => String(a.due).localeCompare(String(b.due)));
    const status = sorted.some(r => r.status === "overdue") ? "overdue"
      : sorted.some(r => r.status === "partial") ? "partial"
      : "pending";

    return {
      ...sorted[0],
      id: `grp-${key}`,
      amt: sorted.reduce((a, r) => a + r.amt, 0),
      collected: sorted.reduce((a, r) => a + r.collected, 0),
      balance: sorted.reduce((a, r) => a + r.balance, 0),
      status,
      due: sorted[0].due,
      per: sorted.length <= 2 ? sorted.map(r => r.per).join(" + ") : `${sorted.length} periods due`,
      isGroup: true,
      items: sorted,
    };
  });

  // ---- Sorting -------------------------------------------------------
  // Rows with no value for the chosen column (e.g. custom income has no
  // room/tenant) always sink to the bottom, whichever direction is active.
  const STATUS_RANK = { overdue: 0, partial: 1, pending: 2, paid: 3 };
  const natCmp = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });

  const sortValue = (row, key) => {
    switch (key) {
      case "type":      return row.type;
      case "room":      return null; // handled separately in sortedAll (property, then room)
      case "tenant":    return row.ten ? (tens.find(t => t.id === row.ten)?.full_name ?? null) : (row.note || null);
      case "period":    return row.per || null;
      case "amt":       return row.amt;
      case "collected": return row.collected;
      case "balance":   return row.balance;
      case "due":       return row.due || null;
      case "status":    return STATUS_RANK[row.status] ?? 99;
      default:          return null;
    }
  };

  const compareValues = (a, b) =>
    typeof a === "number" && typeof b === "number" ? a - b : natCmp(a, b);

  const roomNoOf = (row) => (row.room ? (rooms.find(r => r.id === row.room)?.no ?? "") : "");
  const propNameOf = (row) => properties.find(p => p.id === row.p)?.name ?? "";

  // "Property / Room" sorts by property first, then room number (same as the
  // Tenants list). Rows with no room (custom income) always sink to the bottom.
  const cmpRoom = (a, b) => {
    const ra = roomNoOf(a), rb = roomNoOf(b);
    if (!ra && rb) return 1;
    if (ra && !rb) return -1;
    return natCmp(propNameOf(a), propNameOf(b)) || natCmp(ra, rb);
  };

  const cmpKey = (a, b, key) => {
    if (key === "room") return cmpRoom(a, b);
    const va = sortValue(a, key);
    const vb = sortValue(b, key);
    const aEmpty = va === null || va === undefined || va === "";
    const bEmpty = vb === null || vb === undefined || vb === "";
    if (aEmpty && !bEmpty) return 1;
    if (!aEmpty && bEmpty) return -1;
    if (aEmpty && bEmpty) return 0;
    return compareValues(va, vb);
  };

  const sortedAll = [...all].sort((a, b) => {
    const aEmpty = sortKey === "room" ? !roomNoOf(a) : false;
    const bEmpty = sortKey === "room" ? !roomNoOf(b) : false;
    // Empty values stay at the bottom in both directions.
    if (sortKey === "room" && aEmpty !== bEmpty) return aEmpty ? 1 : -1;
    let c = cmpKey(a, b, sortKey);
    if (sortDir === "desc") c = -c;
    if (c !== 0) return c;
    // Stable tie-breakers (always ascending): property/room, tenant, due date.
    return cmpRoom(a, b) || cmpKey(a, b, "tenant") || cmpKey(a, b, "due");
  });

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir(d => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const columns = [
    { label: "Type", key: "type" },
    { label: "Tenant / Note", key: "tenant" },
    { label: "Property / Room", key: "room" },
    { label: "Period / Category", key: "period" },
    { label: "Due Amount", key: "amt" },
    { label: "Collected", key: "collected" },
    { label: "Balance", key: "balance" },
    { label: "Date", key: "due" },
    { label: "Status", key: "status" },
    { label: "", key: null },
  ];

  // Total Collected and Custom Income should reflect the selected date
  // range, same as the table below (which filters on due date). The
  // backend summary is a global, all-time figure with no date params, so
  // once a from/to date is set these two are computed here instead, over
  // every status (paid included) - collected money from an invoice that's
  // now fully paid, and therefore hidden from the list above, still counts
  // toward "collected". Pending/Overdue stay global: they describe current
  // outstanding balances, not something scoped to a period.
  const inDateRange = (d) => (!fromF || (d && d >= fromF)) && (!toF || (d && d <= toF));
  const dateRangeActive = !!(fromF || toF);
  const allRowsUnfiltered = [...rentRows, ...custRows];
  const rowsInRange = allRowsUnfiltered.filter(r => inDateRange(r.due));
  const totCollRange = rowsInRange.reduce((a, r) => a + r.collected, 0);
  const totCustRange = rowsInRange.filter(r => r.type === "custom").reduce((a, r) => a + r.collected, 0);

  // Authoritative totals from backend summary (when no date range is set).
  // The fallback must sum collected amounts across EVERY status - "all"
  // (below) has fully-paid rent/advance invoices stripped out of it, since
  // those are hidden from the receivables table itself, so it can't be
  // used here or a paid invoice's collected amount would drop out of the
  // Total Collected card too.
  // While the paid-date figure is still loading, show nothing (null) rather than the
  // due-date figure, so the card never flashes one number and then switches to another.
  const totColl = dateRangeActive ? (rangeCollected?.key === `${fromF}|${toF}` ? rangeCollected.value : (rangeFailed ? totCollRange : null)) : (summary?.totalCollected ?? allRowsUnfiltered.reduce((a, r) => a + r.collected, 0));
  const totPend = summary?.pendingBalance ?? (rentRows.filter(r => r.status !== "paid").reduce((a, r) => a + r.balance, 0));
  const totOvd  = summary?.overdueAmount ?? (rentRows.filter(r => r.status === "overdue").reduce((a, r) => a + r.balance, 0));
  const totCust = dateRangeActive ? totCustRange : (summary?.customIncomeTotal ?? (customIncome.filter(c => !c.isPending).reduce((a, c) => a + (c.amt || 0), 0)));
  const overdueCount = summary?.overdueCount ?? rentRows.filter(r => r.status === "overdue").length;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Receivables</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={handleExport} style={{ ...s.btn, background: "rgba(0,0,0,0.05)", color: T.muted, border: `1px solid ${T.bdr}`, display: "flex", alignItems: "center", gap: 5 }}>
            <Download size={13}/>Export
          </button>
          {canRecord && (
            <button onClick={() => setMod("recordByRoom")} style={{ ...s.btn, background: `${T.g}22`, color: T.g, border: `1px solid ${T.g}44`, display: "flex", alignItems: "center", gap: 5 }}>
            <DoorOpen size={13}/>Record by Room
          </button>
          )}
          {canCreateIncome && (
            <button onClick={() => setMod("addCustomIncome")} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}>
            <Plus size={13}/>Add Custom Income
          </button>
          )}
        </div>
      </div>

      {loadingSummary && <Spinner/>}
      {summaryError && <ErrorMsg msg={summaryError} onRetry={fetchSummary}/>}
      {payError && <ErrorMsg msg={payError} onRetry={onRetryPayments}/>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 20 }}>
        <St icon={CheckCircle} label="Total Collected" value={totColl == null ? "…" : AED(totColl)} sub={dateRangeActive ? "Rent + Advance + Custom · selected range" : "Rent + Advance + Custom"} col={T.g}/>
        <St icon={Clock} label="Pending Balance" value={AED(totPend)} sub="Unpaid or partially paid" col={T.a}/>
        <St icon={AlertCircle} label="Overdue" value={AED(totOvd)} sub={`${overdueCount} overdue items`} col={T.r}/>
        <St icon={Tag} label="Custom Income" value={AED(totCust)} sub={dateRangeActive ? `${rowsInRange.filter(r => r.type === "custom").length} entries · selected range` : `${customIncome.length} entries`} col={T.partial}/>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 4, background: T.cbg, border: `1px solid ${T.bdr}`, borderRadius: 8, padding: 3 }}>
          {typeOptions.map(t => (
            <button
              key={t.id}
              onClick={() => setTypeF(t.id)}
              style={{
                ...s.btn,
                padding: "6px 10px",
                fontSize: 11,
                background: typeF === t.id ? T.gold : "transparent",
                color: typeF === t.id ? "#FFF" : T.muted
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
            <Search size={13} style={{ position: "absolute", left: 8, color: T.muted, pointerEvents: "none" }}/>
            <input
              type="text"
              placeholder="Search tenant..."
              value={tenSearch}
              onChange={e => setTenSearch(e.target.value)}
              style={{ ...s.sel, width: 140, paddingLeft: 26 }}
            />
          </div>

          <div style={{ display: "flex", gap: 4, background: T.cbg, border: `1px solid ${T.bdr}`, borderRadius: 8, padding: 3 }}>
            {methodOptions.map(m => (
              <button
                key={m.id}
                onClick={() => setMethodF(m.id)}
                style={{
                  ...s.btn,
                  padding: "6px 10px",
                  fontSize: 11,
                  background: methodF === m.id ? `${T.gold}22` : "rgba(0,0,0,0.05)",
                  color: methodF === m.id ? T.gold : T.muted,
                  border: `1px solid ${methodF === m.id ? T.gold : "transparent"}`
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <select style={{ ...s.sel, width: 125 }} value={stF} onChange={e => setStF(e.target.value)}>
            {statusOptions.map(opt => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>

          <select style={{ ...s.sel, width: 150 }} value={propF} onChange={e => setPropF(e.target.value)}>
            <option value="all">All Properties</option>
            {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>

          <input type="date" style={{ ...s.sel, width: 132 }} value={fromF} onChange={e => setFromF(e.target.value)} title="From date"/>
          <span style={{ fontSize: 11, color: T.muted }}>to</span>
          <input type="date" style={{ ...s.sel, width: 132 }} value={toF} onChange={e => setToF(e.target.value)} title="To date"/>
          {(fromF || toF) && (
            <button onClick={() => { setFromF(""); setToF(""); }} style={{ ...s.btn, padding: "6px 10px", fontSize: 11, background: "rgba(0,0,0,0.05)", color: T.muted }}>
              Clear dates
            </button>
          )}
        </div>
      </div>

      {all.length === 0 ? (
        <EmptyState icon={CreditCard} msg="No receivables match the selected filters." sub="Rent schedules, advances, and other receivables will appear here."/>
      ) : (
        <div style={s.card}>
          <table style={s.tbl}>
            <thead>
              <tr>
                {columns.map((c, i) => {
                  if (!c.key) return <th key={`h-${i}`} style={s.th}></th>;
                  const active = sortKey === c.key;
                  const Icon = active ? (sortDir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
                  return (
                    <th
                      key={c.key}
                      style={{ ...s.th, cursor: "pointer", userSelect: "none", whiteSpace: "nowrap" }}
                      onClick={() => handleSort(c.key)}
                      title={`Sort by ${c.label}`}
                      aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: active ? T.gold : undefined }}>
                        {c.label}
                        <Icon size={11} style={{ opacity: active ? 1 : 0.4 }}/>
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sortedAll.map(row => {
                const ten = row.ten ? tens.find(t => t.id === row.ten) : null;
                const room = row.room ? rooms.find(r => r.id === row.room) : null;
                const prop = properties.find(p => p.id === row.p);
                const typeCol = { rent: T.gold, advance: T.b, custom: T.partial }[row.type] || T.gold;

                return (
                  <tr key={row.id}>
                    <td style={s.td}>
                      <span style={{ ...s.pill, background: `${typeCol}22`, color: typeCol, fontSize: 10 }}>
                        {row.type === "advance" ? "Advance" : row.type === "custom" ? "Custom" : "Rent"}
                      </span>
                    </td>
                    <td style={s.td}>
                      <div style={{ fontWeight: 600, fontSize: 12 }}>{ten?.full_name || row.note || "—"}</div>
                    </td>
                    <td style={s.td}>
                      <div style={{ fontSize: 12, fontWeight: 500 }}>
                        {prop?.name || <span style={{ color: T.partial }}>Company-wide</span>}
                      </div>
                      {room && <div style={{ fontSize: 11, color: T.muted }}>Rm {room.no}</div>}
                    </td>
                    <td style={{ ...s.td, fontSize: 12 }}>{row.per}</td>
                    <td style={{ ...s.td, fontWeight: 700, fontSize: 13 }}>{AED(row.amt)}</td>
                    <td style={{ ...s.td, color: T.g, fontWeight: 600, fontSize: 13 }}>
                      {AED(row.collected)}
                      {row.pendingAmt > 0 && (
                        <div style={{ fontSize: 10, fontWeight: 500, color: T.a }}>+ {AED(row.pendingAmt)} bank, awaiting approval</div>
                      )}
                      {row.badDebtAmt > 0 && (
                        <div style={{ fontSize: 10, fontWeight: 500, color: T.r }}>{AED(row.badDebtAmt)} written off (bad debt)</div>
                      )}
                      {row.pendingBadDebt > 0 && (
                        <div style={{ fontSize: 10, fontWeight: 500, color: T.a }}>{AED(row.pendingBadDebt)} bad debt, awaiting approval</div>
                      )}
                    </td>
                    <td style={{ ...s.td, fontWeight: 700, color: row.balance > 0 ? T.r : T.g, fontSize: 13 }}>
                      {AED(row.balance)}
                    </td>
                    <td style={{ ...s.td, fontSize: 12 }}>{fmt(row.due)}</td>
                    <td style={s.td}><Badge v={row.status}/></td>
                    <td style={s.td}>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        {canRecord && row.type !== "custom" && row.status !== "paid" && (
                          <button
                            onClick={() => setMod(row.isGroup ? "recordTenantRent" : "recordPayment", row)}
                            style={{ ...s.btn, background: `${T.g}22`, color: T.g, padding: "4px 10px", fontSize: 11 }}
                          >
                            Record
                          </button>
                        )}
                        {canDelete && !row.isGroup && (() => {
                          // Guide s10: a rent/advance invoice that already has
                          // money recorded against it can't be deleted -
                          // reverse the payment(s) first. Custom income has
                          // no such block (it's a single entry, not an
                          // invoice with transactions). A consolidated row
                          // (row.isGroup) stands in for several underlying
                          // invoices at once, so deleting "it" is ambiguous -
                          // that action is left to each period's own row,
                          // which only appears once it's no longer grouped
                          // (e.g. after other periods are filtered/paid off).
                          const hasPayments = row.type !== "custom" && row.collected > 0;
                          return (
                            <DeleteBtn
                              iconOnly
                              disabled={hasPayments || deletingId === row.id}
                              title={hasPayments ? "Reverse the recorded payment(s) first" : "Delete"}
                              onClick={() => handleDelete(row)}
                            />
                          );
                        })()}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}