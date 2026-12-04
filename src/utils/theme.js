export const T = {
  bg: "#F4F5F7",
  sbg: "#FFFFFF",
  cbg: "#FFFFFF",
  bdr: "#E5E7EB",
  gold: "#1967FD",
  gold2: "#5990FF",
  txt: "#111827",
  muted: "#6B7280",
  dim: "#ADC8FF",
  white: "#FFFFFF",
  g: "#10B981",
  r: "#EF4444",
  a: "#F59E0B",
  b: "#5990FF",
  v: "#A78BFA",
  partial: "#3B82F6"
};
export const FONT = "'Inter',system-ui,-apple-system,'Segoe UI',Arial,sans-serif";
export const SC = {
  occupied: T.g, vacant: T.a, maintenance: T.r, paid: T.g, pending: T.a,
  overdue: T.r, partial: T.partial, active: T.g, pending_approval: T.b,
  checked_out: T.muted, due: T.gold, upcoming: T.b
};
export const PC = ["#1967FD", "#5990FF", "#ADC8FF", "#10B981", "#EF4444", "#F59E0B"];
export const TTP = { contentStyle: { background: T.sbg, border: `1px solid ${T.bdr}`, borderRadius: 8, color: T.txt, fontSize: 12 } };
export const s = {
  app: { display: "flex", height: "100vh", fontFamily: FONT, background: T.bg, color: T.txt, overflow: "hidden" },
  sb: { width: 226, background: T.sbg, borderRight: `1px solid ${T.bdr}`, display: "flex", flexDirection: "column", flexShrink: 0 },
  main: { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
  tb: { height: 60, boxSizing: "border-box", borderBottom: `1px solid ${T.bdr}`, display: "flex", alignItems: "center", padding: "0 24px", gap: 12, flexShrink: 0, background: T.sbg },
  pg: { flex: 1, overflowY: "auto", padding: 24 },
  card: { background: T.cbg, border: `1px solid ${T.bdr}`, borderRadius: 12, padding: 20 },
  tbl: { width: "100%", borderCollapse: "collapse", fontSize: 13, fontFamily: FONT },
  th: { textAlign: "left", padding: "10px 14px", color: T.muted, fontWeight: 600, borderBottom: `1px solid ${T.bdr}`, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em" },
  td: { padding: "11px 14px", borderBottom: `1px solid ${T.bdr}`, verticalAlign: "middle", fontFamily: FONT },
  inp: { background: "#F9FAFB", border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "8px 12px", color: T.txt, fontSize: 13, outline: "none", width: "100%", boxSizing: "border-box", fontFamily: FONT },
  sel: { background: "#F9FAFB", border: `1px solid ${T.bdr}`, borderRadius: 8, padding: "8px 12px", color: T.txt, fontSize: 13, outline: "none", boxSizing: "border-box", fontFamily: FONT },
  btn: { borderRadius: 8, padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", border: "none", fontFamily: FONT },
  pill: { borderRadius: 20, padding: "3px 10px", fontSize: 11, fontWeight: 700, display: "inline-block", fontFamily: FONT },
  modal: { position: "fixed", inset: 0, background: "rgba(17,24,39,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 20 },
  mbox: { background: T.cbg, border: `1px solid ${T.bdr}`, borderRadius: 16, padding: 28, width: "100%", maxHeight: "90vh", overflowY: "auto" }
};
