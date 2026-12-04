import { useState, useEffect, useCallback } from 'react';
import { CalendarCheck, LogOut } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { fmt } from '../utils/helpers.js';
import { Spinner, ErrorMsg, EmptyState, CheckoutDialog } from '../components/UI.jsx';
import * as api from '../api/index.js';
import { can } from '../utils/permissions.js';

export default function ToBeVacated({ properties = [], user, meta, onCheckout }) {
  const defaultDays = meta?.defaults?.timeframe || 30;
  const [fp, setFp] = useState(user?.prop || "all");
  const [daysF, setDaysF] = useState(defaultDays);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [checkingOutId, setCheckingOutId] = useState(null);
  const [coTenant, setCoTenant] = useState(null); // tenant pending check-out dialog

  // Check Out is available to Admin AND Staff for their own property (user
  // guide s9/s15) - same permission key and default as the Tenants page's
  // own Checkout button, so the two entry points behave identically.
  const canCheckout = can(user, 'tenants.checkout');

  const timeframeOptions = meta?.timeframeOptions;

  const fetchVacating = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getVacatingTenants({ days: daysF, propId: fp });
      setList(data);
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to load vacating tenants.");
    } finally {
      setLoading(false);
    }
  }, [daysF, fp]);

  useEffect(() => {
    fetchVacating();
  }, [fetchVacating]);

  // Called from the dialog's Check Out button (the dialog itself handles
  // the "unpaid invoices" block and the confirmation).
  const handleCheckout = async (tenant) => {
    if (!onCheckout) return;
    setCoTenant(null);
    setCheckingOutId(tenant.id);
    try {
      await onCheckout(tenant.id);
      // The tenant's checked out - re-fetch so they drop off this list
      // (this page keeps its own independent list, separate from the
      // Tenants page's data, so a manual refresh is needed here too).
      fetchVacating();
    } finally {
      setCheckingOutId(null);
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>To Be Vacated</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: "4px 0 0" }}>
            {list.length} tenant{list.length === 1 ? "" : "s"} checking out within {daysF} days
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {!user?.prop && (
            <select style={{ ...s.sel, width: 180 }} value={fp} onChange={e => setFp(e.target.value)}>
              <option value="all">All Properties</option>
              {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <select style={{ ...s.sel, width: 150 }} value={daysF} onChange={e => setDaysF(Number(e.target.value))}>
            {timeframeOptions.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>

      {loading && <Spinner />}
      {!loading && error && <ErrorMsg msg={error} onRetry={fetchVacating} />}
      {!loading && !error && list.length === 0 && (
        <EmptyState
          icon={CalendarCheck}
          color={T.g}
          msg={`No upcoming vacancies in ${daysF} days.`}
          sub="All tenancies remain active through this timeframe."
        />
      )}
      {!loading && !error && list.length > 0 && (
        <div style={s.card}>
          <table style={s.tbl}>
            <thead>
              <tr>
                {["Property", "Room", "Tenant", "Phone", "Check-Out", "Days Left", "Term", ...(canCheckout ? ["Action"] : [])].map(h => (
                  <th key={h} style={s.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map(t => {
                const days = t.daysLeft ?? t.days ?? 0;
                const uc = days <= 3 ? T.r : days <= 7 ? T.a : T.g;

                return (
                  <tr key={t.id}>
                    <td style={{ ...s.td, fontSize: 12 }}>{t.propertyName || t.propName || "—"}</td>
                    <td style={s.td}>
                      <span style={{ ...s.pill, background: `${T.gold}22`, color: T.gold }}>
                        Rm {t.roomNo || t.room}
                      </span>
                    </td>
                    <td style={s.td}><div style={{ fontWeight: 600 }}>{t.name}</div></td>
                    <td style={{ ...s.td, fontSize: 12 }}>{t.ph}</td>
                    <td style={{ ...s.td, fontSize: 12, fontWeight: 600 }}>{fmt(t.co)}</td>
                    <td style={s.td}>
                      <span style={{ ...s.pill, background: `${uc}22`, color: uc }}>
                        {days === 0 ? "Today" : `${days}d`}
                      </span>
                    </td>
                    <td style={{ ...s.td, fontSize: 12 }}>{t.term || "monthly"}</td>
                    {canCheckout && (
                      <td style={s.td}>
                        <button
                          onClick={e => { e.stopPropagation(); setCoTenant(t); }}
                          disabled={checkingOutId === t.id}
                          style={{ ...s.btn, background: `${T.r}18`, color: T.r, padding: "5px 9px", fontSize: 11, display: "inline-flex", alignItems: "center", gap: 4, opacity: checkingOutId === t.id ? 0.6 : 1 }}
                        >
                          <LogOut size={11}/>{checkingOutId === t.id ? "Checking out…" : "Checkout"}
                        </button>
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
        onConfirm={() => handleCheckout(coTenant)}
      />
    </div>
  );
}
