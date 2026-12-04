import { X, Shield, UserCheck, CheckCircle } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { AED, fmt, fmtMon } from '../utils/helpers.js';
import { EmptyState } from '../components/UI.jsx';

export default function Approvals({ tens = [], rooms = [], properties = [], onApprove, onReject }) {
  const pending = tens.filter(t => t.st === "pending_approval");

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <Shield size={20} color={T.b}/>
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Approval Queue</h1>
        <span style={{ ...s.pill, background: `${T.b}22`, color: T.b }}>{pending.length} pending</span>
      </div>

      {pending.length === 0 && (
        <EmptyState
          icon={CheckCircle}
          color={T.g}
          msg="No pending approvals."
          sub="Tenant booking submissions will appear here for review."
        />
      )}

      {pending.map(t => {
        const room = rooms.find(r => r.id === t.room);
        const prop = properties.find(p => p.id === t.p);
        const listedRent = t.listedRent ?? room?.rent ?? 0;
        const agreedRent = t.agreedRent ?? t.br ?? 0;
        const disc = t.discountAmount ?? (listedRent > agreedRent ? listedRent - agreedRent : 0);

        return (
          <div key={t.id} style={{ ...s.card, marginBottom: 14, border: `1px solid ${T.b}44` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ display: "flex", gap: 14 }}>
                <div style={{ width: 44, height: 44, borderRadius: "50%", background: `${T.b}22`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700, color: T.b, flexShrink: 0 }}>
                  {t.name.split(" ").map(x => x[0]).slice(0, 2).join("")}
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{t.name}</div>
                  <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>{t.ph} &middot; {t.em}</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => onReject(t.id)} style={{ ...s.btn, background: `${T.r}22`, color: T.r, padding: "6px 14px", display: "flex", alignItems: "center", gap: 5 }}>
                  <X size={13}/>Reject
                </button>
                <button onClick={() => onApprove(t.id)} style={{ ...s.btn, background: `${T.g}22`, color: T.g, padding: "6px 14px", display: "flex", alignItems: "center", gap: 5 }}>
                  <UserCheck size={13}/>Approve
                </button>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginTop: 16, paddingTop: 16, borderTop: `1px solid ${T.bdr}` }}>
              {[
                ["Property", prop?.name || t.propertyName],
                ["Room", room ? `${room.no} (${room.type})` : t.roomNo],
                ["Listed Rent", AED(listedRent)],
                ["Agreed Rent", AED(agreedRent)],
                ...(disc > 0 ? [["Discount", AED(disc)]] : []),
                ...(t.broker ? [["Broker", t.broker]] : []),
                ["Check-In", fmt(t.ci)],
                ...(t.co ? [["Check-Out", fmt(t.co)]] : []),
                ["Advance", AED(t.adv)],
                ["ID", `${t.idT}: ${t.idN}`],
                ["Docs", (t.docs || []).join(", ") || "None"]
              ].map(([k, v]) => v ? (
                <div key={k}>
                  <div style={{ fontSize: 10, color: T.muted }}>{k}</div>
                  <div style={{ fontSize: 12, fontWeight: 500, color: k === "Discount" ? "#EC4899" : T.txt }}>{v}</div>
                </div>
              ) : null)}
            </div>

            {(t.discountSchedule || []).length > 0 && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${T.bdr}` }}>
                <div style={{ fontSize: 10, color: T.muted, marginBottom: 6, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Discount Schedule
                </div>
                {t.discountSchedule.map((d, i) => {
                  const saving = d.savingPerMonth ?? (agreedRent - parseFloat(d.discountedRent || 0));

                  return (
                    <div key={i} style={{ display: "flex", gap: 16, fontSize: 12, padding: "4px 0", borderBottom: `1px solid ${T.bdr}` }}>
                      <span style={{ color: T.muted }}>
                        {fmtMon(d.fromMonth)}{d.fromMonth !== d.toMonth ? ` – ${fmtMon(d.toMonth)}` : ""}
                      </span>
                      <span style={{ fontWeight: 600, color: T.gold }}>{AED(d.discountedRent)}/mo</span>
                      {saving > 0 && <span style={{ color: "#EC4899" }}>Saving: {AED(saving)}/mo</span>}
                      {d.note && <span style={{ color: T.muted, fontStyle: "italic" }}>{d.note}</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
