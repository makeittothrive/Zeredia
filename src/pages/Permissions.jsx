import { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Save, RotateCcw, Lock } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { Spinner } from '../components/UI.jsx';
import * as api from '../api/index.js';

// Permissions are per DESIGNATION, not per user: whatever is ticked here
// applies to every user whose designation is Staff. Super Admin always has
// everything and is shown read-only.

const DATA_PAGE = 'data'; // "Sensitive data" has no View toggle of its own

export default function Permissions() {
  const [catalog, setCatalog] = useState([]);
  const [saved, setSaved] = useState([]);     // what the server has
  const [draft, setDraft] = useState(new Set()); // what is ticked now
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getRolePermissions();
      setCatalog(data.catalog || []);
      const staff = data.roles?.staff || [];
      setSaved(staff);
      setDraft(new Set(staff));
    } catch (err) {
      setError(err?.response?.data?.detail || 'Unable to load permissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const dirty = useMemo(() => {
    if (saved.length !== draft.size) return true;
    return saved.some(c => !draft.has(c));
  }, [saved, draft]);

  const toggle = (page, index, code) => {
    setNotice(null);
    setDraft(prev => {
      const next = new Set(prev);
      const viewCode = page.actions[0].code;
      const isView = index === 0 && page.id !== DATA_PAGE;
      if (next.has(code)) {
        next.delete(code);
        // Removing View removes every action on that page.
        if (isView) page.actions.forEach(a => next.delete(a.code));
      } else {
        next.add(code);
        // Any action needs View.
        if (page.id !== DATA_PAGE) next.add(viewCode);
      }
      return next;
    });
  };

  const setPageAll = (page, on) => {
    setNotice(null);
    setDraft(prev => {
      const next = new Set(prev);
      page.actions.forEach(a => (on ? next.add(a.code) : next.delete(a.code)));
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const data = await api.saveRolePermissions('staff', [...draft]);
      const staff = data.roles?.staff || [];
      setSaved(staff);
      setDraft(new Set(staff));
      setNotice('Saved. Staff users get the new access the next time they open or refresh the app.');
    } catch (err) {
      const d = err?.response?.data;
      setError(d?.detail || d?.permissions || 'Failed to save permissions.');
    } finally {
      setSaving(false);
    }
  };

  const reset = () => { setDraft(new Set(saved)); setNotice(null); setError(null); };

  if (loading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner/></div>;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={22} color={T.gold}/>Permissions
          </h1>
          <p style={{ fontSize: 13, color: T.muted, margin: '4px 0 0' }}>
            Choose what the <b>Staff</b> designation can see and do. This applies to every staff user.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={reset}
            disabled={!dirty || saving}
            style={{ ...s.btn, background: 'rgba(0,0,0,0.05)', color: T.muted, display: 'flex', alignItems: 'center', gap: 5, opacity: !dirty || saving ? 0.5 : 1 }}
          >
            <RotateCcw size={13}/>Reset
          </button>
          <button
            onClick={save}
            disabled={!dirty || saving}
            style={{ ...s.btn, background: T.gold, color: '#FFF', display: 'flex', alignItems: 'center', gap: 5, opacity: !dirty || saving ? 0.5 : 1 }}
          >
            <Save size={13}/>{saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>

      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: T.r, fontSize: 13 }}>
          {String(error)}
        </div>
      )}
      {notice && (
        <div style={{ background: `${T.g}18`, border: `1px solid ${T.g}44`, borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: T.g, fontSize: 13 }}>
          {notice}
        </div>
      )}

      <div style={{ ...s.card, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px' }}>
        <Lock size={14} color={T.muted}/>
        <span style={{ fontSize: 13, color: T.muted }}>
          <b>Super Admin</b> always has full access to everything and cannot be changed here.
        </span>
      </div>

      <div style={s.card}>
        <table style={s.tbl}>
          <thead>
            <tr>
              <th style={{ ...s.th, width: 180 }}>Page</th>
              <th style={s.th}>Staff can…</th>
              <th style={{ ...s.th, width: 110, textAlign: 'right' }}>Quick set</th>
            </tr>
          </thead>
          <tbody>
            {catalog.map(page => {
              const ticked = page.actions.filter(a => draft.has(a.code)).length;
              return (
                <tr key={page.id}>
                  <td style={{ ...s.td, fontWeight: 600 }}>
                    {page.label}
                    <div style={{ fontSize: 11, color: T.muted, fontWeight: 400 }}>
                      {ticked === 0 ? 'No access' : `${ticked} of ${page.actions.length} allowed`}
                    </div>
                  </td>
                  <td style={s.td}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px' }}>
                      {page.actions.map((a, i) => (
                        <label key={a.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={draft.has(a.code)}
                            onChange={() => toggle(page, i, a.code)}
                          />
                          {a.label}
                        </label>
                      ))}
                    </div>
                  </td>
                  <td style={{ ...s.td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button onClick={() => setPageAll(page, true)} style={{ ...s.btn, padding: '4px 8px', fontSize: 11, background: `${T.gold}18`, color: T.gold, marginRight: 6 }}>All</button>
                    <button onClick={() => setPageAll(page, false)} style={{ ...s.btn, padding: '4px 8px', fontSize: 11, background: 'rgba(0,0,0,0.05)', color: T.muted }}>None</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p style={{ fontSize: 12, color: T.muted, marginTop: 12 }}>
        Staff stay limited to their assigned property. Dropdown lists (properties and rooms) stay readable so forms keep working.
        Staff and Approvals pages are Super Admin only.
      </p>
    </div>
  );
}
