import { useState } from 'react';
import { UserCheck, Plus, Trash2, Shield, User } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { Mo, FL, EmptyState } from '../components/UI.jsx';
import * as api from '../api/index.js';

export default function Staff({ staff = [], setStaff, properties = [], meta }) {
  const [modal, setModal] = useState(null);
  const [editItem, setEditItem] = useState(null);
  const [actionError, setActionError] = useState(null);

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this staff member?")) return;
    setActionError(null);
    try {
      await api.deleteStaff(id);
      setStaff(prev => prev.filter(x => x.id !== id));
    } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to delete staff member.");
    }
  };

  const openAdd = () => { setEditItem(null); setActionError(null); setModal(true); };
  const openEdit = (st) => { setEditItem(st); setActionError(null); setModal(true); };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Staff Management</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: "4px 0 0" }}>
            {staff.length} staff member{staff.length === 1 ? "" : "s"}
          </p>
        </div>
        <button onClick={openAdd} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}>
          <Plus size={14}/>Add Staff
        </button>
      </div>

      {actionError && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "10px 14px", marginBottom: 16, color: T.r, fontSize: 13 }}>
          {actionError}
        </div>
      )}

      {staff.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          msg="No staff added yet."
          sub="Add staff members to grant property-specific access."
        />
      ) : (
        <div style={s.card}>
          <table style={s.tbl}>
            <thead>
              <tr>
                <th style={s.th}>Name</th>
                <th style={s.th}>Username</th>
                <th style={s.th}>Role</th>
                <th style={s.th}>Assigned Property</th>
                <th style={s.th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {staff.map(st => {
                const prop = properties.find(p => p.id === st.prop);
                const isSuperAdmin = st.role === 'super_admin';

                return (
                  <tr key={st.id}>
                    <td style={s.td}><div style={{ fontWeight: 600 }}>{st.name}</div></td>
                    <td style={s.td}>{st.username}</td>
                    <td style={s.td}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {isSuperAdmin ? (
                          <span style={{ ...s.pill, background: `${T.gold}22`, color: T.gold }}>
                            <Shield size={10} style={{ marginRight: 4 }}/>{st.roleLabel || "Super Admin"}
                          </span>
                        ) : (
                          <span style={{ ...s.pill, background: `${T.b}22`, color: T.b }}>
                            <User size={10} style={{ marginRight: 4 }}/>{st.roleLabel || "Staff"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ ...s.td, fontSize: 12 }}>
                      {isSuperAdmin ? (
                        <span style={{ color: T.muted }}>All (Super Admin)</span>
                      ) : (
                        prop?.name || st.propertyName || <span style={{ color: T.muted }}>All Properties</span>
                      )}
                    </td>
                    <td style={s.td}>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button onClick={() => openEdit(st)} style={{ ...s.btn, padding: "4px 10px", background: `${T.b}15`, color: T.b, fontSize: 11 }}>
                          Edit
                        </button>
                        {/* Admin (super_admin) accounts can't be deleted from here */}
                        {!isSuperAdmin && (
                          <button onClick={() => handleDelete(st.id)} style={{ ...s.btn, padding: "4px 8px", background: `${T.r}15`, color: T.r }}>
                            <Trash2 size={13}/>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <Mo title={editItem ? "Edit Staff" : "Add Staff"} onClose={() => setModal(null)}>
          <StaffForm
            init={editItem}
            properties={properties}
            meta={meta}
            onClose={() => setModal(null)}
            onSaved={(savedRecord, isNew) => {
              if (isNew) {
                setStaff(prev => [...prev, savedRecord]);
              } else {
                setStaff(prev => prev.map(x => x.id === savedRecord.id ? savedRecord : x));
              }
              setModal(null);
            }}
          />
        </Mo>
      )}
    </div>
  );
}

function StaffForm({ init, properties = [], meta, onClose, onSaved }) {
  const roleOptions = meta?.userRoles || [
    { id: "staff", label: "Staff" },
    { id: "super_admin", label: "Super Admin" }
  ];
  // Backend's /meta/ endpoint returns {value, label} (not {id, label}) -
  // fall back to .id too so the hardcoded default above still works.
  const roleValue = (r) => r.value ?? r.id;
  const defaultRole = meta?.defaults?.staffRole || roleValue(roleOptions[0]) || "staff";

  const [f, setF] = useState(init || {
    name: "",
    username: "",
    password: "",
    role: defaultRole,
    prop: ""
  });
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState(null);

  const isEdit = !!init;

  const handleSubmit = async () => {
    setLoading(true);
    setFormError(null);
    try {
      if (isEdit) {
        const updated = await api.updateStaff(init.id, f);
        onSaved(updated, false);
      } else {
        const created = await api.createStaff(f);
        onSaved(created, true);
      }
    } catch (err) {
      setFormError(err?.response?.data?.message || "Failed to save staff record.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {formError && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {formError}
        </div>
      )}

      <FL label="Name">
        <input style={s.inp} value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))} placeholder="Full Name"/>
      </FL>
      <FL label="Username">
        <input style={s.inp} value={f.username} onChange={e => setF(x => ({ ...x, username: e.target.value }))} placeholder="Username"/>
      </FL>
      <FL label={isEdit ? "Password (leave blank to keep current)" : "Password"}>
        <input style={s.inp} type="password" value={f.password || ""} onChange={e => setF(x => ({ ...x, password: e.target.value }))} placeholder="Password"/>
      </FL>
      <FL label="Role">
        <select style={{ ...s.sel, width: "100%" }} value={f.role} onChange={e => setF(x => ({ ...x, role: e.target.value }))}>
          {roleOptions.map(r => (
            <option key={roleValue(r)} value={roleValue(r)}>{r.label}</option>
          ))}
        </select>
      </FL>
      {f.role === "staff" && (
        <FL label="Assigned Property">
          <select style={{ ...s.sel, width: "100%" }} value={f.prop || ""} onChange={e => setF(x => ({ ...x, prop: e.target.value }))}>
            <option value="">All Properties (Unrestricted)</option>
            {properties.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </FL>
      )}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button
          onClick={handleSubmit}
          disabled={loading || !f.name || !f.username || (!isEdit && !f.password)}
          style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}
        >
          {loading ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}
