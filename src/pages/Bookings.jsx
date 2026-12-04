import { useState } from 'react';
import { Plus, BookOpen } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { fmt, AED, currentMonthRange } from '../utils/helpers.js';
import { Badge, EmptyState } from '../components/UI.jsx';
import { can } from '../utils/permissions.js';

export default function Bookings({ tens = [], rooms = [], properties = [], user, meta, setMod }) {
  const canAdd = can(user, 'bookings.create');
  const [fp, setFp] = useState(user?.prop || "all");
  const [fr, setFr] = useState("all");
  const [fs, setFs] = useState("all");
  // Check-in date range, starting on the current month (same as Expenses etc.)
  const [fromF, setFromF] = useState(() => currentMonthRange().from);
  const [toF, setToF] = useState(() => currentMonthRange().to);

  const statusOptions = [
    { id: "all", label: "All Status" },
    ...(meta?.bookingStatuses || meta?.tenantStatuses || []).filter(opt => (opt.id ?? opt.value) !== "checked_out")
  ];

  // Checked-out bookings live on the History page, so they are hidden here.
  const safeTens = (Array.isArray(tens) ? tens : []).filter(t => t && t.st !== "checked_out" && t.displayStatus !== "checked_out");
  const safeRooms = Array.isArray(rooms) ? rooms : [];

  // Filter available rooms in dropdown based on selected property
  const availableRooms = safeRooms.filter(r => {
    if (!r) return false;
    if (fp === "all") return true;
    const rProp = r.p ?? r.property?.id ?? r.property ?? r.property_id;
    return String(rProp) === String(fp);
  });

  const list = [...safeTens]
    .sort((a, b) => new Date(b.ci || 0) - new Date(a.ci || 0))
    .filter(t => {
      if (!t) return false;
      const tProp = t.p ?? t.property?.id ?? t.property ?? t.property_id;
      const tRoom = t.room ?? t.room_id ?? (typeof t.room === 'object' ? t.room?.id : null);

      const matchesScope = !user?.prop || String(tProp) === String(user.prop);
      const matchesProp = fp === "all" || String(tProp) === String(fp);
      const matchesRoom = fr === "all" || String(tRoom) === String(fr);
      const tStatus = typeof (t.displayStatus || t.st) === 'object'
        ? (t.displayStatus?.id || t.displayStatus?.name || t.st?.id || t.st?.name)
        : (t.displayStatus || t.st);
      const matchesStatus = fs === "all" || String(tStatus) === String(fs) || String(t.st) === String(fs);

      const ci = String(t.ci || "").slice(0, 10);
      const matchesDate = (!fromF || (ci && ci >= fromF)) && (!toF || (ci && ci <= toF));

      return matchesScope && matchesProp && matchesRoom && matchesStatus && matchesDate;
    });

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Bookings</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: "4px 0 0" }}>{list.length} booking{list.length === 1 ? "" : "s"} shown</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {!user?.prop && (
            <select
              style={{ ...s.sel, width: 170 }}
              value={fp}
              onChange={e => {
                setFp(e.target.value);
                setFr("all");
              }}
            >
              <option value="all">All Properties</option>
              {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <select style={{ ...s.sel, width: 140 }} value={fr} onChange={e => setFr(e.target.value)}>
            <option value="all">All Rooms</option>
            {availableRooms.map(r => {
              const rNo = r.no ?? r.number ?? r.room_number ?? "—";
              return <option key={r.id} value={r.id}>Room {rNo}</option>;
            })}
          </select>
          <input type="date" style={{ ...s.sel, width: 140 }} value={fromF} onChange={e => setFromF(e.target.value)} title="Check-in from"/>
          <span style={{ fontSize: 11, color: T.muted, alignSelf: "center" }}>to</span>
          <input type="date" style={{ ...s.sel, width: 140 }} value={toF} onChange={e => setToF(e.target.value)} title="Check-in to"/>
          {(fromF || toF) && (
            <button onClick={() => { setFromF(""); setToF(""); }} style={{ ...s.btn, padding: "6px 10px", fontSize: 11, background: "rgba(0,0,0,0.05)", color: T.muted }}>
              Clear dates
            </button>
          )}
          <select style={{ ...s.sel, width: 140 }} value={fs} onChange={e => setFs(e.target.value)}>
            {statusOptions.map(opt => (
              <option key={opt.id || opt.value} value={opt.id || opt.value}>{opt.label}</option>
            ))}
          </select>
          {canAdd && (
            <button onClick={() => setMod("addTenant")} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}>
              <Plus size={13}/>New Booking
            </button>
          )}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={BookOpen} msg="No bookings found." sub="New bookings will appear here."/>
      ) : (
        <div style={s.card}>
          <table style={s.tbl}>
            <thead>
              <tr>
                {["Tenant", "Property", "Room", "Broker", "Check-In", "Check-Out", "Term", "Advance Paid", "Status"].map(h => (
                  <th key={h} style={s.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map(t => {
                const tenantRoomId = t.room ?? t.room_id ?? (typeof t.room === 'object' ? t.room?.id : null);
                const room = safeRooms.find(r => String(r.id) === String(tenantRoomId));
                const tenantPropId = t.p ?? t.property ?? (typeof t.property === 'object' ? t.property?.id : null) ?? room?.p;
                const prop = properties.find(p => String(p.id) === String(tenantPropId));

                const roomNo = room?.no ?? room?.number ?? t.roomNo ?? (typeof t.room === 'object' ? (t.room?.no || t.room?.number) : null) ?? "—";
                const termVal = typeof (room?.term || t.term) === 'object'
                  ? (room?.term?.label || room?.term?.name || t.term?.label || t.term?.name)
                  : (room?.term || t.term || "monthly");
                          const propName = prop?.name || t.room.property.name || t.property_name || room?.propertyName || "—";

                const statusVal = typeof (t.displayStatus || t.st) === 'object'
                  ? (t.displayStatus?.id || t.displayStatus?.name || t.st?.id || t.st?.name)
                  : (t.displayStatus || t.st);

                return (
                  <tr key={t.id}>
                    <td style={s.td}>
                                            <div style={{ fontWeight: 600 }}>{t.full_name}</div>

                      <div style={{ fontSize: 10, color: T.muted }}>{t.ph}</div>
                    </td>
                    <td style={{ ...s.td, fontSize: 12 }}>{propName}</td>
                    <td style={s.td}>
                      <span style={{ ...s.pill, background: `${T.gold}22`, color: T.gold }}>
                        Rm {roomNo}
                      </span>
                    </td>
                    <td style={{ ...s.td, fontSize: 11, color: t.broker ? T.dim : T.muted }}>{t.broker || "—"}</td>
                    <td style={{ ...s.td, fontSize: 12 }}>{fmt(t.ci)}</td>
                    <td style={{ ...s.td, fontSize: 12 }}>{fmt(t.co)}</td>
                    <td style={s.td}>
                      <span style={{ ...s.pill, background: `${T.b}22`, color: T.b }}>{termVal}</span>
                    </td>
                    <td style={{ ...s.td, fontSize: 12 }}>{AED(t.advRecv ?? 0)}</td>
                    <td style={s.td}><Badge v={statusVal}/></td>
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
