import { T, s } from '../utils/theme.js';
import { AED } from '../utils/helpers.js';
import { RD, EditBtn, EmptyState } from '../components/UI.jsx';
import { Plus, Building2 } from 'lucide-react';
import { can } from '../utils/permissions.js';

export default function Properties({ properties = [], user, setMod }) {
  const canAdd = can(user, 'properties.create');
  const canEdit = can(user, 'properties.edit');
  const canViewRevenue = can(user, 'revenue.view');

  // Filter scoped properties if user is property-restricted and backend hasn't already filtered
  const vP = user?.prop ? properties.filter(p => p.id === user.prop) : properties;

  if (vP.length === 0) {
    return (
      <div>
        <div style={{ marginBottom: 20, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Properties</h1>
            <p style={{ fontSize: 13, color: T.muted, margin: "4px 0 0" }}>0 properties &middot; UAE</p>
          </div>
          {canAdd && (
            <button onClick={() => setMod("addProperty")} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 6 }}>
              <Plus size={14}/> Add Property
            </button>
          )}
        </div>
        <EmptyState icon={Building2} msg="No properties found." sub="Properties managed by the system will appear here."/>
      </div>
    );
  }

  // Group properties by backend-provided group or portfolio
  const groupMap = {};
  vP.forEach(prop => {
    const gKey = prop.group?.id || "general";
    const gLabel = prop.group?.name || "General";
    const col = prop.group?.color_hex || (prop.group?.code === "AH" ? "#A78BFA" : T.gold);

    if (!groupMap[gKey]) {
      groupMap[gKey] = {
        key: gKey,
        label: gLabel,
        col,
        props: []
      };
    }
    groupMap[gKey].props.push(prop);
  });

  return (
    <div>
      <div style={{ marginBottom: 20, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Properties</h1>
          <p style={{ fontSize: 13, color: T.muted, margin: "4px 0 0" }}>{vP.length} properties &middot; UAE</p>
        </div>
        {canAdd && (
          <button onClick={() => setMod("addProperty")} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 6 }}>
            <Plus size={14}/> Add Property
          </button>
        )}
      </div>

      {Object.values(groupMap).map(({ key, label, col, props: vp }) => {
        if (!vp.length) return null;
        return (
          <div key={key} style={{ marginBottom: 28 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: col, letterSpacing: "0.12em", marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ width: 24, height: 2, background: col }}/>
              {String(label).toUpperCase()} PORTFOLIO
              <div style={{ flex: 1, height: 2, background: `${col}33` }}/>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: 14 }}>
              {vp.map(prop => {
                const stats = prop.stats || {};
                const occ = stats.occupied ?? 0;
                const vac = stats.vacant ?? 0;
                const avl = stats.available ?? 0;
                const tbv = stats.toBeVacated ?? 0;
                const activeTenantsCount = stats.activeTenants ?? 0;
                const netIncome = stats.netIncome ?? 0;
                const advanceReturned = stats.advanceReturned ?? 0;
                const groupDisplay = prop.group?.name || "Portfolio";

                return (
                  <div key={prop.id} style={{ ...s.card, borderTop: `3px solid ${col}` }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 700 }}>{prop.name}</div>
                        <div style={{ fontSize: 11, color: T.muted, marginTop: 3 }}>{prop.property_type?.name} &middot; UAE</div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ ...s.pill, background: `${col}22`, color: col }}>{groupDisplay}</span>
                        {canEdit && <EditBtn onClick={() => setMod("editProperty", prop)}/>}
                      </div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, marginBottom: 14 }}>
                      {[["Occ.", occ, T.g], ["Vacant", vac, T.a], ["Available", avl, "#8B5CF6"], ["To Vacate", tbv, T.b]].map(([l, v, c]) => (
                        <div key={l} style={{ background: T.bg, borderRadius: 8, padding: "8px 6px", textAlign: "center" }}>
                          <div style={{ fontSize: 20, fontWeight: 700, color: c }}>{v}</div>
                          <div style={{ fontSize: 10, color: T.muted }}>{l}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", borderTop: `1px solid ${T.bdr}`, paddingTop: 12 }}>
                      <div>
                        <div style={{ fontSize: 10, color: T.muted }}>Active Tenants</div>
                        <div style={{ fontSize: 14, fontWeight: 700 }}>{activeTenantsCount}</div>
                      </div>
                      {canViewRevenue ? (
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: 10, color: T.muted }}>Net Income</div>
                          <div style={{ fontSize: 14, fontWeight: 700, color: T.gold }}>{AED(netIncome)}</div>
                          {advanceReturned > 0 && (
                            <div style={{ fontSize: 10, color: "#EC4899" }}>−{AED(advanceReturned)} returned</div>
                          )}
                        </div>
                      ) : (
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: 10, color: T.muted }}>Revenue</div>
                          <RD/>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
