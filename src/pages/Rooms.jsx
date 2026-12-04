import { useState } from 'react';
import { Plus, DoorOpen } from 'lucide-react';
import { T, s, SC } from '../utils/theme.js';
import { AED } from '../utils/helpers.js';
import { Badge, EditBtn, DeleteBtn, EmptyState } from '../components/UI.jsx';
import { can } from '../utils/permissions.js';

export default function Rooms({ rooms = [], properties = [], user, meta, setMod, onDelete }) {
  const canAdd = can(user, 'rooms.create');
  const canEdit = can(user, 'rooms.edit');
  const canViewRent = can(user, 'revenue.view');
  // Delete is Admin-only (user guide s6/s15) - backend also enforces this
  // and blocks the request with a 409 if the room has any tenant history
  // (Tenant.room is a PROTECT FK), so this just hides a button that would
  // otherwise 403/409 for staff / rooms with history.
  const canDelete = can(user, 'rooms.delete');

  const [fp, setFp] = useState(user?.prop || "all");
  const [fs, setFs] = useState("all");
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (room, roomNo) => {
    if (!window.confirm(`Delete Room ${roomNo}? This cannot be undone. (Rooms with any tenant history can't be deleted.)`)) return;
    setDeletingId(room.id);
    try {
      await onDelete?.(room.id);
    } catch {
      // handleDeleteRoom in App.jsx surfaces the error via actionError banner
    } finally {
      setDeletingId(null);
    }
  };

  // Status options are backend-driven from metadata
  const statusOptions = [
    { id: "all", label: "All Status" },
    ...(meta?.roomStatuses || []).filter(opt => (opt.id ?? opt.value) !== "maintenance"),
    { id: "available", label: "Available" }
  ];

  const safeRooms = Array.isArray(rooms) ? rooms : [];

  const disp = safeRooms.filter(r => {
    if (!r) return false;
    const roomPropId = r.p ?? r.property?.id ?? r.property ?? r.property_id;
    const matchesProp = fp === "all" || String(roomPropId) === String(fp);
    const roomSt = (typeof r.effectiveStatus === 'object' ? (r.effectiveStatus?.id || r.effectiveStatus?.name) : r.effectiveStatus)
      || (typeof r.status === 'object' ? (r.status?.id || r.status?.name) : r.status)
      || "vacant";
    const matchesStatus = fs === "all"
      || (fs === "available" ? !!r.is_available : (roomSt === fs || String(r.status) === String(fs)));
    return matchesProp && matchesStatus;
  });

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Rooms</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: "4px 0 0" }}>{disp.length} shown</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {!user?.prop && (
            <select style={{ ...s.sel, width: 170 }} value={fp} onChange={e => setFp(e.target.value)}>
              <option value="all">All Properties</option>
              {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <select style={{ ...s.sel, width: 140 }} value={fs} onChange={e => setFs(e.target.value)}>
            {statusOptions.map(opt => <option key={opt.id || opt.value} value={opt.id || opt.value}>{opt.label}</option>)}
          </select>
          {canAdd && (
            <button onClick={() => setMod("addRoom")} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}>
              <Plus size={13}/>Add Room
            </button>
          )}
        </div>
      </div>

      {disp.length === 0 ? (
        <EmptyState icon={DoorOpen} msg="No rooms match the selected criteria." sub="Try adjusting your property or status filter."/>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(210px,1fr))", gap: 12 }}>
          {disp.map(room => {
            const es = (typeof room.effectiveStatus === 'object' ? (room.effectiveStatus?.id || room.effectiveStatus?.name) : room.effectiveStatus)
              || (typeof room.status === 'object' ? (room.status?.id || room.status?.name) : room.status)
              || "vacant";
            const sc = SC[es] || T.muted;
            const rT = Array.isArray(room.activeTenants) ? room.activeTenants : [];
            const roomPropId = room.p ?? room.property?.id ?? room.property ?? room.property_id;
            const propName = room.propertyName || properties.find(p => String(p.id) === String(roomPropId))?.name || "—";
            const roomType = typeof room.type === 'object' ? (room.type?.name || room.type?.label || room.type?.code) : (room.type || "Standard");
            const roomTerm = typeof room.term === 'object' ? (room.term?.label || room.term?.name || room.term?.id) : (room.term || "Monthly");
            const roomNo = room.no ?? room.number ?? room.room_number ?? "—";
            const roomFloor = room.fl ?? room.floor ?? "—";

            return (
              <div
                key={room.id || `${roomNo}-${roomPropId}`}
                onClick={() => setMod("roomDetail", room)}
                style={{ ...s.card, cursor: "pointer", borderTop: `3px solid ${sc}`, transition: "transform .12s" }}
                onMouseEnter={e => e.currentTarget.style.transform = "translateY(-2px)"}
                onMouseLeave={e => e.currentTarget.style.transform = "translateY(0)"}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>Room {roomNo}</div>
                    <div style={{ fontSize: 10, color: T.muted }}>Floor {roomFloor} &middot; {propName}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Badge v={es}/>
                    {canEdit && <EditBtn onClick={e => { e.stopPropagation(); setMod("editRoom", room); }}/>}
                    {canDelete && (
                      <DeleteBtn
                        iconOnly
                        disabled={deletingId === room.id}
                        title="Delete room"
                        onClick={e => { e.stopPropagation(); handleDelete(room, roomNo); }}
                      />
                    )}
                  </div>
                </div>
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${T.bdr}` }}>
                  {canViewRent && (
                    <div style={{ fontSize: 12, fontWeight: 700, color: T.gold }}>
                      {AED(room.rent)} <span style={{ fontSize: 10, fontWeight: 400, color: T.muted }}>/ {roomTerm}</span>
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: T.dim }}>{roomType}</div>
                  {rT.length > 0 ? (
                    <div style={{ marginTop: 6 }}>
                      {rT.map((t, idx) => {
                        const tName = typeof t === 'object' ? (t.name || `${t.first_name || ''} ${t.last_name || ''}`.trim() || 'Tenant') : String(t);
                        return <div key={t.id || tName || idx} style={{ fontSize: 11 }}>{tName}</div>;
                      })}
                      {rT.length > 1 && (
                        <span style={{ ...s.pill, background: `${T.b}22`, color: T.b, fontSize: 10, marginTop: 4 }}>
                          {rT.length} tenants
                        </span>
                      )}
                    </div>
                  ) : (
                    (es === "vacant" || es === "occupied") && (
                      <div style={{ marginTop: 6, fontSize: 11, color: es === "vacant" ? T.a : T.g }}>
                        {es === "vacant" ? "Available" : "Occupied"}
                      </div>
                    )
                  )}
                  {(room.discountSchedule || []).length > 0 && (
                    <div style={{ fontSize: 9, color: "#EC4899", marginTop: 4 }}>Discount available</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
