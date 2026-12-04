// Pure UI presentation formatters (No business logic or domain calculations)

export const AED = v => `AED ${Math.round(Number(v || 0)).toLocaleString()}`;
export const pct = v => `${(Number(v || 0) * 100).toFixed(2)}%`;
export const fmt = d => d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
export const fmtMon = m => {
  if (!m) return "—";
  try {
    const d = new Date(m.length === 7 ? m + "-01" : m);
    return isNaN(d.getTime()) ? m : d.toLocaleString("en", { month: "long", year: "numeric" });
  } catch {
    return m;
  }
};
// First/last day of the current calendar month, as YYYY-MM-DD strings, using
// local date parts (not UTC) so it can't land on the wrong day near midnight.
export const currentMonthRange = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const pad = n => String(n).padStart(2, "0");
  const lastDay = new Date(y, m + 1, 0).getDate();
  return { from: `${y}-${pad(m + 1)}-01`, to: `${y}-${pad(m + 1)}-${pad(lastDay)}` };
};

export const fmtStay = days => {
  if (days == null) return "—";
  const n = Number(days);
  const base = `${n} day${n === 1 ? "" : "s"}`;
  return n >= 60 ? `${base} (≈ ${Math.round(n / 30.4)} mo)` : base;
};

// The API sends the logged-in user's name as `full_name` (falls back to the
// username on the backend). Older code read `user.name`, which is never set.
export const userDisplayName = (u) =>
  (u && (u.full_name || u.name || [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username)) || "";

export const userInitials = (u) => {
  const n = userDisplayName(u).trim();
  if (!n) return "U";
  return n.split(/\s+/).map(x => x[0]).slice(0, 2).join("").toUpperCase();
};