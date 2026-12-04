import { useState, useEffect, useCallback } from 'react';
import { Users2, Calendar, Percent, HandCoins, Settings, Plus } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { AED, fmt, pct } from '../utils/helpers.js';
import { Badge, Spinner, ErrorMsg, EmptyState, Mo, FL } from '../components/UI.jsx';
import * as api from '../api/index.js';
import { can } from '../utils/permissions.js';

export default function Brokers({ user, meta, setMod, brokerPayments }) {
  const canPay = can(user, 'brokers.pay');
  const [selMon, setSelMon] = useState(() => new Date().toISOString().slice(0, 7));
  const [brokersData, setBrokersData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);

  const monthOptions = meta?.monthOptions || meta?.discountMonths || [];

  const fetchBrokers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getBrokersSummary({ month: selMon });
      setBrokersData(data?.brokers || data || []);
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to load brokers data.");
    } finally {
      setLoading(false);
    }
    // `brokerPayments` is included below purely as a refresh trigger: the
    // summary (commission/paid/pendingBalance per tenant) is only computed
    // server-side, so whenever the global broker-payments list changes
    // (e.g. right after recording a payment in the modal) we need to
    // re-fetch it here too. Without this, the table keeps showing the
    // pre-payment "Pending Balance", the Pay button stays visible with a
    // now-stale default amount, and submitting it again fails with
    // "Exceeds the remaining commission balance of 0.00" because the
    // backend correctly recalculates the balance from scratch.
  }, [selMon, brokerPayments]);

  useEffect(() => {
    fetchBrokers();
  }, [fetchBrokers]);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Brokers</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: "4px 0 0" }}>
            {brokersData.length} broker{brokersData.length === 1 ? "" : "s"}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end" }}>
          <Calendar size={14} color={T.gold}/>
          <span style={{ fontSize: 12, color: T.muted }}>Show dues for</span>
          <select style={{ ...s.sel, width: 140 }} value={selMon} onChange={e => setSelMon(e.target.value)}>
            {monthOptions.map(m => (
              <option key={m.val || m.value} value={m.val || m.value}>
                {m.label}
              </option>
            ))}
          </select>
          {can(user, 'brokers.edit') && (
            <button
            onClick={() => setMod("brokerSettings")}
            style={{ ...s.btn, background: `${T.gold}22`, color: T.gold, display: "flex", alignItems: "center", gap: 5 }}
          >
            <Settings size={13}/>Commission Rates
          </button>
          )}
          {can(user, 'brokers.edit') && (
            <button
            onClick={() => setCreateOpen(true)}
            style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}
          >
            <Plus size={13}/>Create Broker
          </button>
          )}
        </div>
      </div>

      {loading && <Spinner/>}
      {!loading && error && <ErrorMsg msg={error} onRetry={fetchBrokers}/>}
      {!loading && !error && brokersData.length === 0 && (
        <EmptyState
          icon={Users2}
          msg="No brokers recorded yet."
          sub="Broker commissions will appear here when bookings with brokers are created."
        />
      )}

      {!loading && !error && brokersData.map(broker => {
        const hasDueThisMon = broker.hasDueThisMonth;
        const totalComm = broker.totalCommission ?? 0;
        const paidAmt = broker.paid ?? 0;
        const outstanding = broker.pendingBalance ?? 0;
        const bTenants = broker.tenants || [];

        return (
          <div key={broker.name} style={{ ...s.card, marginBottom: 16, borderLeft: hasDueThisMon ? `3px solid ${T.gold}` : `3px solid ${T.bdr}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 42, height: 42, borderRadius: "50%", background: `${T.gold}22`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700, color: T.gold, flexShrink: 0 }}>
                  {broker.name.split(" ").map(x => x[0]).slice(0, 2).join("")}
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 16, fontWeight: 700 }}>{broker.name}</span>
                    {broker.isStaff && (
                      <span style={{ ...s.pill, background: `${T.b}22`, color: T.b, fontSize: 10 }}>Staff Broker</span>
                    )}
                    {hasDueThisMon && (
                      <span style={{ ...s.pill, background: `${T.gold}22`, color: T.gold, fontSize: 10 }}>Due this month</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>
                    {broker.tenantCount || bTenants.length} tenant{(broker.tenantCount || bTenants.length) === 1 ? "" : "s"}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 20, textAlign: "right" }}>
                <div>
                  <div style={{ fontSize: 10, color: T.muted }}>Total Commission</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: T.gold }}>{AED(totalComm)}</div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: T.muted }}>Paid</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: T.g }}>{AED(paidAmt)}</div>
                </div>
                <div style={{ background: outstanding > 0 ? `${T.a}15` : "transparent", borderRadius: 8, padding: outstanding > 0 ? "8px 12px" : 0 }}>
                  <div style={{ fontSize: 10, color: T.muted }}>Pending Balance</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: outstanding > 0 ? T.a : T.muted }}>
                    {AED(outstanding)}
                  </div>
                </div>
              </div>
            </div>

            <table style={s.tbl}>
              <thead>
                <tr>
                  {["Tenant", "Property", "Room", "Stay", "Comm. Due Date", "Rate", "Commission", "Paid", "Pending Balance", "Action"].map(h => (
                    <th key={h} style={s.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bTenants.map(t => {
                  const comm = t.commission ?? 0;
                  const paid = t.paid ?? 0;
                  const bal = t.pendingBalance ?? 0;
                  const inMon = t.isDueThisMonth;

                  return (
                    <tr key={t.id} style={{ background: inMon ? "rgba(25,103,253,0.05)" : "transparent" }}>
                      <td style={s.td}>
                        <div style={{ fontWeight: 600 }}>{t.name}</div>
                        <Badge v={t.status}/>
                      </td>
                      <td style={{ ...s.td, fontSize: 12 }}>{t.propertyName || "—"}</td>
                      <td style={s.td}>
                        <span style={{ ...s.pill, background: `${T.gold}22`, color: T.gold }}>
                          Rm {t.roomNo}
                        </span>
                      </td>
                      <td style={{ ...s.td, fontSize: 12 }}>
                        {t.stayDays == null ? "—" : `${t.stayDays}d`}
                        {t.stayTier && (
                          <span style={{ color: t.stayDays > 90 ? T.g : T.a, fontSize: 10, marginLeft: 4 }}>
                            {t.stayTier}
                          </span>
                        )}
                      </td>
                      <td style={{ ...s.td, fontSize: 12, color: inMon ? T.gold : T.dim, fontWeight: inMon ? 700 : 400 }}>
                        {fmt(t.dueDate)}
                        {inMon && (
                          <span style={{ ...s.pill, background: `${T.gold}22`, color: T.gold, fontSize: 9, marginLeft: 6 }}>
                            This Month
                          </span>
                        )}
                      </td>
                      <td style={s.td}>
                        <span style={{ ...s.pill, background: `${T.v}22`, color: T.v, display: "inline-flex", alignItems: "center", gap: 3 }}>
                          <Percent size={9}/>{pct(t.rate)}
                        </span>
                      </td>
                      <td style={{ ...s.td, fontWeight: 700, color: T.gold }}>{AED(comm)}</td>
                      <td style={{ ...s.td, color: T.g, fontWeight: 600 }}>{AED(paid)}</td>
                      <td style={{ ...s.td, fontWeight: 700, color: bal > 0 ? T.a : T.g }}>
                        {AED(bal)}
                      </td>
                      <td style={s.td}>
                        {canPay && bal > 0 && (
                          <button
                            onClick={() => setMod("recordBrokerPayment", t)}
                            style={{ ...s.btn, background: `${T.gold}22`, color: T.gold, padding: "4px 10px", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}
                          >
                            <HandCoins size={11}/>Pay
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}

      {createOpen && (
        <Mo title="Create Broker" onClose={() => setCreateOpen(false)}>
          <CreateBrokerForm
            onClose={() => setCreateOpen(false)}
            onCreated={() => {
              setCreateOpen(false);
              fetchBrokers();
            }}
          />
        </Mo>
      )}
    </div>
  );
}

function CreateBrokerForm({ onClose, onCreated }) {
  const [f, setF] = useState({ name: "", isStaff: false });
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState(null);

  const handleSubmit = async () => {
    setLoading(true);
    setFormError(null);
    try {
      await api.createBroker(f);
      onCreated();
    } catch (err) {
      setFormError(err?.response?.data?.name?.[0] || err?.response?.data?.message || "Failed to create broker.");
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
        <input style={s.inp} value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))} placeholder="Broker Name"/>
      </FL>
      <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, marginBottom: 8, cursor: "pointer", fontSize: 13 }}>
        <input
          type="checkbox"
          checked={!!f.isStaff}
          onChange={e => setF(x => ({ ...x, isStaff: e.target.checked }))}
        />
        Staff Broker
        <span style={{ color: T.muted, fontSize: 11 }}>(uses the staff commission rate instead of the outside-broker rate)</span>
      </label>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button
          onClick={handleSubmit}
          disabled={loading || !f.name.trim()}
          style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}
        >
          {loading ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}
