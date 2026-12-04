import { useState, useEffect } from 'react';
import { Plus, X, CheckCircle, UserPlus, ChevronRight, Tag, Layers, Wallet, Landmark, CreditCard, HandCoins, History, Ban, Percent, ArrowRightLeft } from 'lucide-react';
import { T, s, SC } from '../utils/theme.js';
import { AED, fmt, fmtMon } from '../utils/helpers.js';
import { Badge, FL, MethodTag, DeleteBtn, BlacklistBadge } from '../components/UI.jsx';
import * as api from '../api/index.js';
import { can } from '../utils/permissions.js';

// Shown only when the payment method is Bank. Optional - the bank reference
// helps the admin match the entry on the Reconciliation page.
const TxnNoField = ({ method, value, onChange }) => method === "bank" ? (
  <FL label="Transaction Number (optional)">
    <input
      style={s.inp}
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder="Bank reference / transaction no."
      maxLength={100}
    />
  </FL>
) : null;

// "Bad Debt" is only offered when recording RENT collections (not for income, expenses or
// broker payments, so it is added here instead of coming from the shared payment-method list). It
// records NO money: the amount stays outstanding until an admin approves it on the Bad Debt page,
// and is then written off the invoice (never counted as income).
const BAD_DEBT_METHOD = { id: "bad_debt", label: "Bad Debt" };

// Bad debt applies to RENT invoices only - never advance (security deposit) payments.
const isRentPayment = p => !!p && p.type !== "advance" && !String(p.id).startsWith("adv-");

const BadDebtNote = ({ method, value, onChange }) => method === "bad_debt" ? (
  <>
    <FL label="Reason (optional)">
      <input
        style={s.inp}
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder="e.g. Tenant absconded, unreachable…"
        maxLength={255}
      />
    </FL>
    <div style={{ flex: "0 0 100%", background: `${T.r}12`, border: `1px solid ${T.r}33`, borderRadius: 8, padding: "8px 12px", marginBottom: 12, fontSize: 12, color: T.r }}>
      Bad debt needs admin approval. No money is received: the amount stays outstanding until it is approved on the Bad Debt page, then it is written off this invoice (not counted as income).
    </div>
  </>
) : null;

const validatePhone = value => {
  const phone = String(value || '').trim();
  const digits = phone.replace(/\D/g, '');
  return phone.startsWith('+') && digits.length >= 7 && digits.length <= 15 && /^[+][0-9\s().-]+$/.test(phone)
    || !phone.startsWith('+') && digits.length >= 7 && digits.length <= 15 && /^[0-9\s().-]+$/.test(phone);
};

// ─── TENANT TYPEAHEAD ──────────────────────────────────────────────────────
// Lets the user search for a tenant they've booked before (by name or
// phone) and pick them from a dropdown, autofilling name/phone/email/ID
// into the booking form instead of re-typing them. Purely a search+pick
// helper - it doesn't hold its own "value", the caller owns the form
// state and receives the picked profile via onPick.
export function TenantTypeahead({ onPick, placeholder = "Search existing tenant by name or phone…" }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  // A blacklisted profile the user clicked on - shows the "can't book"
  // notice instead of picking them into the form.
  const [blocked, setBlocked] = useState(null);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      api.searchTenantProfiles(query)
        .then(rows => { if (!cancelled) setResults(rows || []); })
        .catch(() => { if (!cancelled) setResults([]); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  const pick = row => {
    setQ("");
    setResults([]);
    setOpen(false);
    // Blacklisted: don't autofill the form - show why instead.
    if (row.is_blacklisted) {
      setBlocked(row);
      return;
    }
    onPick({
      name: row.full_name || "",
      ph: row.phone || "",
      em: row.email || "",
      idT: row.id_type || "",
      idN: row.id_number || "",
    });
  };

  return (
    <div style={{ position: "relative", marginBottom: 14 }}>
      <input
        style={s.inp}
        value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
      />
      {open && q.trim().length >= 2 && (
        <div style={{
          position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20,
          background: T.card || "#FFF", border: `1px solid ${T.bdr}`, borderRadius: 8,
          marginTop: 4, maxHeight: 220, overflowY: "auto", boxShadow: "0 8px 24px rgba(0,0,0,0.12)"
        }}>
          {loading && <div style={{ padding: "10px 12px", fontSize: 12, color: T.muted }}>Searching…</div>}
          {!loading && results.length === 0 && (
            <div style={{ padding: "10px 12px", fontSize: 12, color: T.muted }}>No matching tenant found.</div>
          )}
          {!loading && results.map(row => (
            <div
              key={row.id}
              onMouseDown={() => pick(row)}
              style={{ padding: "8px 12px", cursor: row.is_blacklisted ? "not-allowed" : "pointer", borderBottom: `1px solid ${T.bdr}`, opacity: row.is_blacklisted ? 0.75 : 1 }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: T.txt }}>{row.full_name}</div>
                {row.is_blacklisted && <BlacklistBadge/>}
              </div>
              <div style={{ fontSize: 11, color: T.muted }}>
                {row.phone}{row.email ? ` · ${row.email}` : ""} · {row.stay_count} stay{row.stay_count === 1 ? "" : "s"}
              </div>
            </div>
          ))}
        </div>
      )}

      {blocked && (
        <div style={s.modal} onClick={e => e.target === e.currentTarget && setBlocked(null)}>
          <div style={{ ...s.mbox, maxWidth: 400, padding: 28 }}>
            <div style={{ display: "flex", gap: 14, alignItems: "flex-start", marginBottom: blocked.blacklisted_reason ? 18 : 22 }}>
              <div style={{ background: `${T.r}18`, borderRadius: 12, padding: 10, display: "flex", flexShrink: 0 }}>
                <Ban size={20} color={T.r}/>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: T.txt, marginBottom: 4 }}>Tenant is blacklisted</div>
                <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.5 }}>
                  <b style={{ color: T.txt }}>{blocked.full_name}</b> is blacklisted and cannot be booked into a room.
                </div>
              </div>
              <button onClick={() => setBlocked(null)} style={{ background: "none", border: "none", color: T.muted, cursor: "pointer", padding: 0 }}>
                <X size={18}/>
              </button>
            </div>

            {blocked.blacklisted_reason && (
              <div style={{ background: `${T.r}0F`, border: `1px solid ${T.r}33`, borderRadius: 10, padding: "12px 14px", marginBottom: 18 }}>
                <div style={{ fontSize: 10, color: T.r, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>Reason</div>
                <div style={{ fontSize: 13, color: T.txt }}>{blocked.blacklisted_reason}</div>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button onClick={() => setBlocked(null)} style={{ ...s.btn, background: T.gold, color: "#FFF" }}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── BROKER TYPEAHEAD ──────────────────────────────────────────────────────
// Free-text broker name field with a styled suggestions dropdown, drawn
// from every broker name already on file (`suggestions`, passed in by the
// caller - see brokerSuggestions in Add/EditTenantModal). Replaces the
// native <input list>/<datalist> combo so broker entry matches the app's
// own dropdown styling instead of the browser's default one. Still a
// free-text field underneath - picking a suggestion just fills it in -
// but only an existing broker can be saved (see isKnownBroker); a new
// broker must be created on the Brokers page.
//
// Every broker on file is offered here regardless of property - no
// property-based filtering of staff brokers any more (there used to be,
// scoped off a staff account's assigned property, but that's gone now
// that Broker rows are created directly from the Brokers page instead of
// being derived from a staff user).
export function BrokerTypeahead({ value, onChange, suggestions = [], placeholder = "Select or type broker name…" }) {
  const [open, setOpen] = useState(false);

  // `suggestions` items are normally {name, isStaff} objects from
  // meta.brokers, but this also accepts plain strings so any other
  // caller isn't forced into that shape - normalized once here so the
  // rest of the component doesn't care which it got.
  const norm = suggestions.map(b => (typeof b === "string" ? { name: b, isStaff: false } : b));

  const q = (value || "").trim().toLowerCase();
  const filtered = q ? norm.filter(b => b.name.toLowerCase().includes(q)) : norm;

  const pick = name => {
    onChange(name);
    setOpen(false);
  };

  return (
    <div style={{ position: "relative" }}>
      <input
        style={s.inp}
        value={value}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
      />
      {open && filtered.length > 0 && (
        <div style={{
          position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20,
          background: T.card || "#FFF", border: `1px solid ${T.bdr}`, borderRadius: 8,
          marginTop: 4, maxHeight: 180, overflowY: "auto", boxShadow: "0 8px 24px rgba(0,0,0,0.12)"
        }}>
          {filtered.map(b => (
            <div
              key={b.name}
              onMouseDown={() => pick(b.name)}
              style={{ padding: "8px 12px", cursor: "pointer", borderBottom: `1px solid ${T.bdr}`, fontSize: 13, color: T.txt, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
            >
              <span>{b.name}</span>
              {b.isStaff && (
                <span style={{ ...s.pill, background: `${T.b}22`, color: T.b, fontSize: 9, flexShrink: 0 }}>Staff</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// True when `name` is blank or matches (case-insensitively) a broker that
// already exists. Brokers are created only on the Brokers page, so the
// tenant/booking modals use this to refuse a typed name that isn't on file.
function isKnownBroker(name, suggestions = []) {
  const q = (name || "").trim().toLowerCase();
  if (!q) return true;
  return suggestions.some(b => (typeof b === "string" ? b : b.name).toLowerCase() === q);
}

// ─── DISCOUNT SCHEDULE EDITOR ─────────────────────────────────────────────
// amountMode: the field takes the DISCOUNT (AED off the base rent per month) instead of the
// resulting rent. Items still carry `discountedRent` (= baseRent - discount), so saving is unchanged.
export function DiscountSchedEditor({ items = [], onChange, baseRent, meta, amountMode = false }) {
  const monthOptions = meta?.discountMonths || [];
  const defaultFrom = monthOptions[0]?.val || "";
  const defaultTo = monthOptions[2]?.val || defaultFrom;

  const add = () => onChange([...items, { fromMonth: defaultFrom, toMonth: defaultTo, discountedRent: "", note: "" }]);
  const rem = i => onChange(items.filter((_, idx) => idx !== i));
  const upd = (i, k, v) => onChange(items.map((x, idx) => idx === i ? { ...x, [k]: v } : x));

  return (
    <div>
      {items.map((d, i) => {
        const discAmt = baseRent && d.discountedRent ? baseRent - parseFloat(d.discountedRent) : 0;
        return (
          <div key={i} style={{ background: T.bg, borderRadius: 10, padding: "12px 14px", marginBottom: 10 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
              <div style={{ flex: 1, minWidth: 140 }}>
                <div style={{ fontSize: 10, color: T.muted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>From</div>
                <select style={{ ...s.sel, width: "100%" }} value={d.fromMonth} onChange={e => upd(i, "fromMonth", e.target.value)}>
                  {monthOptions.map(m => <option key={m.val || m.id} value={m.val || m.id}>{m.label}</option>)}
                </select>
              </div>
              <div style={{ fontSize: 11, color: T.muted, paddingTop: 18 }}>to</div>
              <div style={{ flex: 1, minWidth: 140 }}>
                <div style={{ fontSize: 10, color: T.muted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>To</div>
                <select style={{ ...s.sel, width: "100%" }} value={d.toMonth} onChange={e => upd(i, "toMonth", e.target.value)}>
                  {monthOptions.map(m => <option key={m.val || m.id} value={m.val || m.id}>{m.label}</option>)}
                </select>
              </div>
              <div style={{ flex: 1, minWidth: 120 }}>
                <div style={{ fontSize: 10, color: T.muted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{amountMode ? "Discount (AED / month)" : "Discounted Rent (AED)"}</div>
                {amountMode ? (
                  <input
                    style={s.inp}
                    type="number"
                    min="0"
                    value={d.discountedRent === "" || d.discountedRent == null ? "" : String((parseFloat(baseRent) || 0) - parseFloat(d.discountedRent))}
                    onChange={e => upd(i, "discountedRent", e.target.value === "" ? "" : String((parseFloat(baseRent) || 0) - (parseFloat(e.target.value) || 0)))}
                    placeholder="0"
                  />
                ) : (
                  <input style={s.inp} type="number" value={d.discountedRent} onChange={e => upd(i, "discountedRent", e.target.value)} placeholder="0"/>
                )}
                {amountMode && d.discountedRent !== "" && d.discountedRent != null && (
                  <div style={{ fontSize: 11, color: T.muted, marginTop: 3 }}>Rent charged: <b>{AED(parseFloat(d.discountedRent))}</b>/month</div>
                )}
              </div>
              <button onClick={() => rem(i)} style={{ ...s.btn, background: `${T.r}22`, color: T.r, padding: "6px 10px", marginTop: 18 }}>
                <X size={12}/>
              </button>
            </div>
            {discAmt > 0 && (
              <div style={{ background: "#EC489915", borderRadius: 6, padding: "5px 10px", fontSize: 11, color: "#EC4899", display: "flex", alignItems: "center", gap: 6 }}>
                <Tag size={10}/>Discount: {AED(discAmt)}/month for {fmtMon(d.fromMonth)}{d.fromMonth !== d.toMonth ? ` – ${fmtMon(d.toMonth)}` : ""}
              </div>
            )}
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 10, color: T.muted, marginBottom: 3, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Note (optional)</div>
              <input style={s.inp} value={d.note || ""} onChange={e => upd(i, "note", e.target.value)} placeholder="e.g. Inaugural offer, First-year discount…"/>
            </div>
          </div>
        );
      })}
      <button onClick={add} style={{ ...s.btn, background: `${T.g}22`, color: T.g, fontSize: 12, padding: "7px 14px", display: "flex", alignItems: "center", gap: 5 }}>
        <Plus size={12}/>Add Discount Period
      </button>
      {items.length > 0 && (
        <div style={{ fontSize: 11, color: T.muted, marginTop: 8 }}>
          Months not covered by a discount period will be charged at the full agreed rent{baseRent ? ` (${AED(baseRent)}/mo)` : ""}.
        </div>
      )}
    </div>
  );
}

// ─── RECORD PAYMENT MODAL ─────────────────────────────────────────────────
export function RecordPaymentModal({ payment, tens = [], rooms = [], meta, onClose, onRecord }) {
  const ten = tens.find(t => t.id === payment.ten);
  const rm = rooms.find(r => r.id === payment.room);
  const rem = payment.balance ?? (payment.amt - (payment.collected || 0));
  const coll = payment.collected ?? (payment.amt - rem);

  const defaultMethod = meta?.defaults?.paymentMethod || meta?.paymentMethods?.[0]?.id || "";
  const [amt, setAmt] = useState(String(Math.round(rem)));
  const [method, setMethod] = useState(defaultMethod);
  const [txnNo, setTxnNo] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const paymentMethods = meta?.paymentMethods || [];

  const rentMethods = isRentPayment(payment) ? [...paymentMethods, BAD_DEBT_METHOD] : paymentMethods;

  const sub = async () => {
    const a = parseFloat(amt) || 0;
    if (a <= 0) return;
    setLoading(true);
    setError(null);
    try {
      await onRecord(payment.id, { amount: a, method, date, transaction_number: method === "bank" ? txnNo : "", note: method === "bad_debt" ? note : "" });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to record payment.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
          {ten?.name || payment.tenantName || "Payment"}{rm ? ` · Rm ${rm.no}` : ""} — {payment.per}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10 }}>
          {[["Total Due", AED(payment.amt), T.txt], ["Collected", AED(coll), T.g], ["Remaining", AED(rem), T.a]].map(([l, v, c]) => (
            <div key={l}>
              <div style={{ fontSize: 10, color: T.muted }}>{l}</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: c }}>{v}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
        <FL label={`Amount to Record (AED) — max ${AED(rem)}`} half>
          <input style={s.inp} type="number" value={amt} onChange={e => setAmt(e.target.value)} max={rem}/>
        </FL>
        <FL label="Date" half>
          <input style={s.inp} type="date" value={date} onChange={e => setDate(e.target.value)}/>
        </FL>
        <FL label="Payment Method">
          <div style={{ display: "flex", gap: 8 }}>
            {rentMethods.map(pm => {
              const active = method === pm.id;
              const isCash = pm.id === "cash";
              const col = pm.id === "bad_debt" ? T.r : isCash ? T.g : T.b;
              return (
                <button
                  key={pm.id}
                  onClick={() => setMethod(pm.id)}
                  style={{
                    ...s.btn,
                    flex: 1,
                    background: active ? `${col}22` : "rgba(0,0,0,0.06)",
                    color: active ? col : T.muted,
                    border: `1px solid ${active ? col : T.bdr}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 5
                  }}
                >
                  {pm.id === "bad_debt" ? <Ban size={13}/> : isCash ? <Wallet size={13}/> : <Landmark size={13}/>}
                  {pm.label}
                </button>
              );
            })}
          </div>
        </FL>
      <TxnNoField method={method} value={txnNo} onChange={setTxnNo}/>
      <BadDebtNote method={method} value={note} onChange={setNote}/>
      </div>
      {parseFloat(amt) > 0 && parseFloat(amt) < rem && (
        <div style={{ background: `${T.partial}18`, border: `1px solid ${T.partial}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.partial }}>
          Partial payment — remaining {AED(rem - parseFloat(amt))} will stay as outstanding balance.
        </div>
      )}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button onClick={sub} disabled={loading || !parseFloat(amt)} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}>
          <CheckCircle size={13}/>{loading ? "Recording…" : "Record Payment"}
        </button>
      </div>
    </div>
  );
}

// ─── RECORD BY ROOM MODAL ─────────────────────────────────────────────────
export function RecordByRoomModal({ pays = [], tens = [], rooms = [], properties = [], meta, onClose, onRecord }) {
  const [propId, setPropId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [amounts, setAmounts] = useState({});
  const defaultMethod = meta?.defaults?.paymentMethod || meta?.paymentMethods?.[0]?.id || "";
  const [method, setMethod] = useState(defaultMethod);
  const [txnNo, setTxnNo] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const propRooms = rooms.filter(r => {
    const rProp = r.p ?? r.property?.id ?? r.property ?? r.property_id;
    return String(rProp) === String(propId);
  });
  const outstanding = propId && roomId
    ? pays.filter(p => String(p.p) === String(propId) && String(p.room) === String(roomId) && p.status !== "paid")
    : [];

  const setAmt = (id, v) => setAmounts(a => ({ ...a, [id]: v }));
  const anyEntered = outstanding.some(p => parseFloat(amounts[p.id]) > 0 && !(method === "bad_debt" && !isRentPayment(p)));

  const paymentMethods = meta?.paymentMethods || [];
  const hasRent = outstanding.some(isRentPayment);
  const rentMethods = hasRent ? [...paymentMethods, BAD_DEBT_METHOD] : paymentMethods;
  useEffect(() => { if (!hasRent && method === "bad_debt") setMethod(defaultMethod); }, [hasRent, method, defaultMethod]);
  const skipItem = p => method === "bad_debt" && !isRentPayment(p);

  const sub = async () => {
    setLoading(true);
    setError(null);
    try {
      const promises = outstanding
        .filter(p => parseFloat(amounts[p.id]) > 0 && !skipItem(p))
        .map(p => onRecord(p.id, { amount: parseFloat(amounts[p.id]), method, date, transaction_number: method === "bank" ? txnNo : "", note: method === "bad_debt" ? note : "" }));
      await Promise.all(promises);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to record payments.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, color: T.muted, marginBottom: 5, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Property</div>
          <select style={{ ...s.sel, width: "100%" }} value={propId} onChange={e => { setPropId(e.target.value); setRoomId(""); setAmounts({}); }}>
            <option value="">Select property…</option>
            {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, color: T.muted, marginBottom: 5, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Room</div>
          <select style={{ ...s.sel, width: "100%" }} value={roomId} onChange={e => { setRoomId(e.target.value); setAmounts({}); }} disabled={!propId}>
            <option value="">Select room…</option>
            {propRooms.map(r => {
              const rNo = r.no ?? r.number ?? r.room_number ?? "—";
              const rType = typeof r.type === 'object' ? (r.type?.name || r.type?.label || r.type?.code) : (r.type || "Standard");
              return <option key={r.id} value={r.id}>Room {rNo} — {rType}</option>;
            })}
          </select>
        </div>
      </div>

      {propId && roomId && outstanding.length === 0 && (
        <div style={{ background: `${T.g}18`, border: `1px solid ${T.g}44`, borderRadius: 8, padding: "12px 16px", textAlign: "center", color: T.g, fontSize: 13 }}>
          <CheckCircle size={14} style={{ marginRight: 6 }}/>No outstanding receivables for this room.
        </div>
      )}

      {outstanding.length > 0 && (
        <>
          <div style={{ fontSize: 11, color: T.muted, marginBottom: 10, fontWeight: 600, textTransform: "uppercase" }}>
            Outstanding Items — Room {rooms.find(r => r.id === roomId)?.no}
          </div>
          {outstanding.map(p => {
            const ten = tens.find(t => t.id === p.ten);
            const rem = p.balance ?? (p.amt - (p.collected || 0));
            const coll = p.collected ?? (p.amt - rem);

            return (
              <div key={p.id} style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      {ten?.name || "—"} <span style={{ fontSize: 10, color: T.muted }}>— {p.type === "advance" || String(p.id).startsWith("adv-") ? "Advance" : "Rent"}</span>
                    </div>
                    <div style={{ fontSize: 11, color: T.muted }}>{p.per} &middot; Due {fmt(p.due)}</div>
                  </div>
                  <Badge v={p.status}/>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginBottom: 10 }}>
                  {[["Total Due", AED(p.amt), T.txt], ["Collected", AED(coll), T.g], ["Remaining", AED(rem), T.a]].map(([l, v, c]) => (
                    <div key={l} style={{ textAlign: "center", background: T.cbg, borderRadius: 6, padding: "6px 8px" }}>
                      <div style={{ fontSize: 10, color: T.muted }}>{l}</div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: c }}>{v}</div>
                    </div>
                  ))}
                </div>
                <div>
                  <div style={{ fontSize: 11, color: T.muted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    Amount to Record (AED) — max {AED(rem)}
                  </div>
                  <input
                    style={s.inp}
                    type="number"
                    placeholder={`Enter amount (up to ${rem})`}
                    value={amounts[p.id] || ""}
                    onChange={e => setAmt(p.id, e.target.value)}
                    max={rem}
                    disabled={skipItem(p)}
                  />
                  {skipItem(p) && (
                    <div style={{ fontSize: 11, color: T.muted, marginTop: 4 }}>Bad debt is not available for advance payments.</div>
                  )}
                  {parseFloat(amounts[p.id]) > 0 && parseFloat(amounts[p.id]) < rem && (
                    <div style={{ fontSize: 11, color: T.partial, marginTop: 4 }}>
                      Balance of {AED(rem - parseFloat(amounts[p.id]))} will remain as outstanding.
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div style={{ display: "flex", gap: 12, marginTop: 6, marginBottom: 12 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: T.muted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Date</div>
              <input style={s.inp} type="date" value={date} onChange={e => setDate(e.target.value)}/>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: T.muted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Method</div>
              <div style={{ display: "flex", gap: 8 }}>
                {rentMethods.map(pm => {
                  const active = method === pm.id;
                  const isCash = pm.id === "cash";
                  const col = pm.id === "bad_debt" ? T.r : isCash ? T.g : T.b;
                  return (
                    <button
                      key={pm.id}
                      onClick={() => setMethod(pm.id)}
                      style={{
                        ...s.btn,
                        flex: 1,
                        background: active ? `${col}22` : "rgba(0,0,0,0.06)",
                        color: active ? col : T.muted,
                        border: `1px solid ${active ? col : T.bdr}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 5
                      }}
                    >
                      {pm.id === "bad_debt" ? <Ban size={13}/> : isCash ? <Wallet size={13}/> : <Landmark size={13}/>}
                      {pm.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
      <TxnNoField method={method} value={txnNo} onChange={setTxnNo}/>
      <BadDebtNote method={method} value={note} onChange={setNote}/>
        </>
      )}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button onClick={sub} disabled={loading || !anyEntered} style={{ ...s.btn, background: anyEntered ? T.gold : "rgba(0,0,0,0.1)", color: anyEntered ? "#FFF" : T.muted, display: "flex", alignItems: "center", gap: 5 }}>
          <CheckCircle size={13}/>{loading ? "Recording…" : "Record Payment"}
        </button>
      </div>
    </div>
  );
}

// ─── RECORD TENANT RENT MODAL ──────────────────────────────────────────────
// Opens from a single, consolidated "Rent Due" (or "Advance Due") row on the
// Receivables page that folds together every not-yet-paid period owed by one
// tenant. Each underlying period (a separate Payment row in the backend) is
// still listed and paid individually here - entering an amount against, say,
// the second month's card and submitting calls onRecord with THAT period's
// id, so the payment is saved against that exact month; any other period
// left blank (e.g. the first month) stays outstanding untouched. This never
// merges the underlying records - it only merges how they're *displayed*.
export function RecordTenantRentModal({ group, tens = [], meta, onClose, onRecord }) {
  const items = group?.items || [];
  const ten = tens.find(t => t.id === group?.ten);
  const [amounts, setAmounts] = useState({});
  const defaultMethod = meta?.defaults?.paymentMethod || meta?.paymentMethods?.[0]?.id || "";
  const [method, setMethod] = useState(defaultMethod);
  const [txnNo, setTxnNo] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const setAmt = (id, v) => setAmounts(a => ({ ...a, [id]: v }));
  const anyEntered = items.some(p => parseFloat(amounts[p.id]) > 0 && !(method === "bad_debt" && !isRentPayment(p)));
  const paymentMethods = meta?.paymentMethods || [];
  const hasRent = items.some(isRentPayment);
  const rentMethods = hasRent ? [...paymentMethods, BAD_DEBT_METHOD] : paymentMethods;
  useEffect(() => { if (!hasRent && method === "bad_debt") setMethod(defaultMethod); }, [hasRent, method, defaultMethod]);
  const skipItem = p => method === "bad_debt" && !isRentPayment(p);

  const sub = async () => {
    if (!anyEntered) return;
    setLoading(true);
    setError(null);
    try {
      const promises = items
        .filter(p => parseFloat(amounts[p.id]) > 0 && !skipItem(p))
        .map(p => onRecord(p.id, { amount: parseFloat(amounts[p.id]), method, date, transaction_number: method === "bank" ? txnNo : "", note: method === "bad_debt" ? note : "" }));
      await Promise.all(promises);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to record payments.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>
        {ten?.full_name || ten?.name || group?.ten || "Tenant"} — {items.length} periods due
      </div>
      {items.map(p => {
        const rem = p.balance ?? (p.amt - (p.collected || 0));
        const coll = p.collected ?? (p.amt - rem);
        return (
          <div key={p.id} style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{p.per}</div>
                <div style={{ fontSize: 11, color: T.muted }}>Due {fmt(p.due)}</div>
              </div>
              <Badge v={p.status}/>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginBottom: 10 }}>
              {[["Total Due", AED(p.amt), T.txt], ["Collected", AED(coll), T.g], ["Remaining", AED(rem), T.a]].map(([l, v, c]) => (
                <div key={l} style={{ textAlign: "center", background: T.cbg, borderRadius: 6, padding: "6px 8px" }}>
                  <div style={{ fontSize: 10, color: T.muted }}>{l}</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: c }}>{v}</div>
                </div>
              ))}
            </div>
            <div>
              <div style={{ fontSize: 11, color: T.muted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Amount to Record (AED) — max {AED(rem)}
              </div>
              <input
                style={s.inp}
                type="number"
                placeholder={`Enter amount (up to ${rem})`}
                value={amounts[p.id] || ""}
                onChange={e => setAmt(p.id, e.target.value)}
                max={rem}
                disabled={skipItem(p)}
              />
              {skipItem(p) && (
                <div style={{ fontSize: 11, color: T.muted, marginTop: 4 }}>Bad debt is not available for advance payments.</div>
              )}
              {parseFloat(amounts[p.id]) > 0 && parseFloat(amounts[p.id]) < rem && (
                <div style={{ fontSize: 11, color: T.partial, marginTop: 4 }}>
                  Balance of {AED(rem - parseFloat(amounts[p.id]))} will remain as outstanding.
                </div>
              )}
            </div>
          </div>
        );
      })}
      <div style={{ display: "flex", gap: 12, marginTop: 6, marginBottom: 12 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, color: T.muted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Date</div>
          <input style={s.inp} type="date" value={date} onChange={e => setDate(e.target.value)}/>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, color: T.muted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Method</div>
          <div style={{ display: "flex", gap: 8 }}>
            {rentMethods.map(pm => {
              const active = method === pm.id;
              const isCash = pm.id === "cash";
              const col = pm.id === "bad_debt" ? T.r : isCash ? T.g : T.b;
              return (
                <button
                  key={pm.id}
                  onClick={() => setMethod(pm.id)}
                  style={{
                    ...s.btn,
                    flex: 1,
                    background: active ? `${col}22` : "rgba(0,0,0,0.06)",
                    color: active ? col : T.muted,
                    border: `1px solid ${active ? col : T.bdr}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 5
                  }}
                >
                  {pm.id === "bad_debt" ? <Ban size={13}/> : isCash ? <Wallet size={13}/> : <Landmark size={13}/>}
                  {pm.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <TxnNoField method={method} value={txnNo} onChange={setTxnNo}/>
      <BadDebtNote method={method} value={note} onChange={setNote}/>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button onClick={sub} disabled={loading || !anyEntered} style={{ ...s.btn, background: anyEntered ? T.gold : "rgba(0,0,0,0.1)", color: anyEntered ? "#FFF" : T.muted, display: "flex", alignItems: "center", gap: 5 }}>
          <CheckCircle size={13}/>{loading ? "Recording…" : "Record Payment"}
        </button>
      </div>
    </div>
  );
}

// ─── ADD CUSTOM INCOME MODAL ──────────────────────────────────────────────
export function AddCustomIncomeModal({ properties = [], meta, onClose, onAdd }) {
  const categoryOptions = meta?.customIncomeCategories || [];
  // category_id must be the category's UUID (the API expects a PK), not its label.
  const defaultCategory = categoryOptions.find(c => c.id === meta?.defaults?.customIncomeCategory || c.label === meta?.defaults?.customIncomeCategory)?.id || categoryOptions[0]?.id || "";
  const defaultMethod = meta?.defaults?.paymentMethod || meta?.paymentMethods?.[0]?.id || "";

  const [f, setF] = useState({
    p: "",
    amt: "",
    cat: defaultCategory,
    note: "",
    method: defaultMethod,
    txnNo: "",
    date: new Date().toISOString().slice(0, 10)
  });

  // Meta can finish loading after the modal opens - pick the first category then.
  useEffect(() => {
    if (!f.cat && categoryOptions[0]?.id) setF(x => ({ ...x, cat: categoryOptions[0].id }));
  }, [categoryOptions.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const paymentMethods = meta?.paymentMethods || [];

  const sub = async () => {
    if (!f.amt) return;
    if (!f.cat) { setError("Please select a category."); return; }
    setLoading(true);
    setError(null);
    try {
      await onAdd({
        p: f.p || null,
        amt: parseFloat(f.amt),
        cat: f.cat,
        note: f.note,
        method: f.method,
        transaction_number: f.method === "bank" ? f.txnNo : "",
        date: f.date
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to record custom income.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
        <FL label="Property (leave blank for company-wide)">
          <select style={{ ...s.sel, width: "100%" }} value={f.p} onChange={e => setF(x => ({ ...x, p: e.target.value }))}>
            <option value="">Company-wide (all properties)</option>
            {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </FL>
        <FL label="Category" half>
          <select style={{ ...s.sel, width: "100%" }} value={f.cat} onChange={e => setF(x => ({ ...x, cat: e.target.value }))}>
            {categoryOptions.map(c => (
              <option key={c.id} value={c.id}>{c.label || c.name}</option>
            ))}
          </select>
        </FL>
        <FL label="Amount (AED)" half>
          <input style={s.inp} type="number" value={f.amt} onChange={e => setF(x => ({ ...x, amt: e.target.value }))} placeholder="0"/>
        </FL>
        <FL label="Note / Description">
          <input style={s.inp} value={f.note} onChange={e => setF(x => ({ ...x, note: e.target.value }))} placeholder="e.g. Parking slot B-12, January"/>
        </FL>
        <FL label="Date" half>
          <input style={s.inp} type="date" value={f.date} onChange={e => setF(x => ({ ...x, date: e.target.value }))}/>
        </FL>
        <FL label="Received Via" half>
          <div style={{ display: "flex", gap: 8 }}>
            {paymentMethods.map(pm => {
              const active = f.method === pm.id;
              const isCash = pm.id === "cash";
              const col = isCash ? T.g : T.b;
              return (
                <button
                  key={pm.id}
                  onClick={() => setF(x => ({ ...x, method: pm.id }))}
                  style={{
                    ...s.btn,
                    flex: 1,
                    background: active ? `${col}22` : "rgba(0,0,0,0.06)",
                    color: active ? col : T.muted,
                    border: `1px solid ${active ? col : T.bdr}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 5
                  }}
                >
                  {isCash ? <Wallet size={13}/> : <Landmark size={13}/>}
                  {pm.label}
                </button>
              );
            })}
          </div>
        </FL>
        <TxnNoField method={f.method} value={f.txnNo} onChange={v => setF(x => ({ ...x, txnNo: v }))}/>
      </div>
      {!f.p && (
        <div style={{ background: `${T.partial}18`, border: `1px solid ${T.partial}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.partial }}>
          This will be recorded as company-wide income not tied to any specific property.
        </div>
      )}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button onClick={sub} disabled={loading || !f.amt} style={{ ...s.btn, background: f.amt ? T.gold : "rgba(0,0,0,0.1)", color: f.amt ? "#FFF" : T.muted, display: "flex", alignItems: "center", gap: 5 }}>
          <Plus size={13}/>{loading ? "Recording…" : "Record Income"}
        </button>
      </div>
    </div>
  );
}

// ─── ADD EXPENSE MODAL ────────────────────────────────────────────────────
export function AddExpenseModal({ rooms = [], tens = [], properties = [], meta, onClose, onAdd }) {
  const categoryOptions = meta?.expenseCategories || [];
  const defaultCategory = meta?.defaults?.expenseCategory || categoryOptions[0]?.label || categoryOptions[0]?.id || "";
  const defaultMethod = meta?.defaults?.paymentMethod || meta?.paymentMethods?.[0]?.id || "";

  const [f, setF] = useState({
    propId: "",
    roomId: "",
    tid: "",
    amt: "",
    cat: defaultCategory,
    date: new Date().toISOString().slice(0, 10),
    desc: "",
    vendor: "",
    method: defaultMethod,
    txnNo: ""
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const isAR = f.cat === "Advance Return";
  const isC = f.cat === "Common Expense";
  // Advance Return: every tenant (active or checked out) whose deposit refund
  // is still pending, from the backend. Pending = advance cash received
  // (payment table) - advance already refunded (Advance Return expenses).
  // Fully refunded tenants are not returned, so they never appear here.
  const [pendingReturns, setPendingReturns] = useState([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [pendingError, setPendingError] = useState(null);
  useEffect(() => {
    if (!isAR) return;
    let cancelled = false;
    setPendingLoading(true);
    setPendingError(null);
    api.getPendingAdvanceReturns()
      .then(list => { if (!cancelled) setPendingReturns(list); })
      .catch(err => {
        if (cancelled) return;
        setPendingReturns([]);
        // Surface the real failure (404 = backend not updated, 403 = not a
        // super admin, network = server down) instead of a misleading
        // "no pending advance returns".
        const status = err?.response?.status;
        setPendingError(`Could not load pending advance returns${status ? ` (HTTP ${status})` : ""}: ${err?.response?.data?.message || err?.message || "request failed"}`);
      })
      .finally(() => { if (!cancelled) setPendingLoading(false); });
    return () => { cancelled = true; };
  }, [isAR]);
  const pT = isAR ? pendingReturns.filter(t => (f.propId ? String(t.propId) === String(f.propId) : true)) : [];
  const selectedRefundable = f.tid ? (pendingReturns.find(t => t.id === f.tid)?.pending ?? null) : null;
  const ok = isC ? !!f.amt : (!!(f.propId && f.amt) && (!isAR || !!f.tid));

  const paymentMethods = meta?.paymentMethods || [];

  const sub = async () => {
    if (!ok) return;
    setLoading(true);
    setError(null);
    try {
      const ten = isAR ? (pendingReturns.find(t => t.id === f.tid) || tens.find(t => t.id === f.tid)) : null;
      await onAdd({
        p: isC ? null : f.propId,
        room: isC ? null : (f.roomId || null),
        tid: f.tid || null,
        amt: parseFloat(f.amt),
        cat: f.cat,
        date: f.date,
        desc: f.desc || (ten ? `Advance refund – ${ten.name}` : ""),
        vendor: isAR ? "" : f.vendor,
        method: f.method,
        transaction_number: f.method === "bank" ? f.txnNo : ""
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to record expense.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
        <FL label="Category" half>
          <select style={{ ...s.sel, width: "100%" }} value={f.cat} onChange={e => setF(x => ({ ...x, cat: e.target.value, tid: "", roomId: "", propId: e.target.value === "Common Expense" ? "" : x.propId }))}>
            {categoryOptions.map(c => <option key={c.id || c.label} value={c.label || c.id}>{c.label || c.id}</option>)}
          </select>
        </FL>
        <FL label="Amount (AED)" half>
          <input style={s.inp} type="number" value={f.amt} onChange={e => setF(x => ({ ...x, amt: e.target.value }))}/>
        </FL>
        {!isC && (
          <FL label="Property">
            <select style={{ ...s.sel, width: "100%" }} value={f.propId} onChange={e => setF(x => ({ ...x, propId: e.target.value, roomId: "", tid: "" }))}>
              <option value="">Select…</option>
              {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </FL>
        )}
        {isC && (
          <div style={{ flex: "0 0 100%", background: `${T.partial}18`, border: `1px solid ${T.partial}44`, borderRadius: 8, padding: "10px 14px", marginBottom: 14, fontSize: 12, color: T.partial, display: "flex", alignItems: "center", gap: 8 }}>
            <Layers size={14}/>Common Expense will be allocated across properties by the backend.
          </div>
        )}
        {isAR && (
          <FL label="Tenant *">
            <select style={{ ...s.sel, width: "100%" }} value={f.tid} onChange={e => {
              const t = pT.find(x => x.id === e.target.value);
              setF(x => ({ ...x, tid: e.target.value, amt: t ? String(t.pending) : x.amt, roomId: t ? t.roomId : x.roomId, propId: t ? t.propId : x.propId }));
            }}>
              <option value="">{pendingLoading ? "Loading…" : "Select tenant…"}</option>
              {pT.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}{t.status === "checked_out" ? " (Checked out)" : ""} — Pending: {AED(t.pending)}
                </option>
              ))}
            </select>
            {pendingError && (
              <div style={{ fontSize: 11, color: T.r, marginTop: 6 }}>{pendingError}</div>
            )}
            {!pendingLoading && !pendingError && pT.length === 0 && (
              <div style={{ fontSize: 11, color: T.muted, marginTop: 6 }}>
                No pending advance returns{f.propId ? " in this property" : ""}.
              </div>
            )}
            {selectedRefundable != null && parseFloat(f.amt) > selectedRefundable && (
              <div style={{ fontSize: 11, color: T.r, marginTop: 6 }}>
                Amount is more than the {AED(selectedRefundable)} still pending for this tenant.
              </div>
            )}
          </FL>
        )}
        {!isAR && !isC && (
          <FL label="Room (optional)">
            <select style={{ ...s.sel, width: "100%" }} value={f.roomId} onChange={e => setF(x => ({ ...x, roomId: e.target.value }))}>
              <option value="">Common Area</option>
              {rooms.filter(r => {
                if (!f.propId) return true;
                const rProp = r.p ?? r.property?.id ?? r.property ?? r.property_id;
                return String(rProp) === String(f.propId);
              }).map(r => {
                const rNo = r.no ?? r.number ?? r.room_number ?? "—";
                return <option key={r.id} value={r.id}>Room {rNo}</option>;
              })}
            </select>
          </FL>
        )}
        <FL label="Date" half>
          <input style={s.inp} type="date" value={f.date} onChange={e => setF(x => ({ ...x, date: e.target.value }))}/>
        </FL>
        <FL label="Method" half>
          <div style={{ display: "flex", gap: 8 }}>
            {paymentMethods.map(pm => {
              const active = f.method === pm.id;
              const isCash = pm.id === "cash";
              const col = isCash ? T.g : T.b;
              return (
                <button
                  key={pm.id}
                  onClick={() => setF(x => ({ ...x, method: pm.id }))}
                  style={{
                    ...s.btn,
                    flex: 1,
                    background: active ? `${col}22` : "rgba(0,0,0,0.06)",
                    color: active ? col : T.muted,
                    border: `1px solid ${active ? col : T.bdr}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 5
                  }}
                >
                  {isCash ? <Wallet size={13}/> : <Landmark size={13}/>}
                  {pm.label}
                </button>
              );
            })}
          </div>
        </FL>
        <TxnNoField method={f.method} value={f.txnNo} onChange={v => setF(x => ({ ...x, txnNo: v }))}/>
        <FL label="Vendor" half>
          <input style={s.inp} value={f.vendor} onChange={e => setF(x => ({ ...x, vendor: e.target.value }))} disabled={isAR}/>
        </FL>
        <FL label="Description">
          <input style={s.inp} value={f.desc} onChange={e => setF(x => ({ ...x, desc: e.target.value }))} placeholder={isAR ? "Auto-filled" : "Description…"}/>
        </FL>
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button onClick={sub} disabled={loading || !ok} style={{ ...s.btn, background: ok ? (isAR ? "#EC4899" : T.gold) : "rgba(0,0,0,0.1)", color: ok ? "#FFF" : T.muted, display: "flex", alignItems: "center", gap: 5 }}>
          <Plus size={13}/>{loading ? "Recording…" : (isAR ? "Record Return" : "Add Expense")}
        </button>
      </div>
    </div>
  );
}

// ─── RECORD BROKER PAYMENT MODAL ─────────────────────────────────────────
export function RecordBrokerPaymentModal({ tenant, meta, properties = [], onClose, onRecord }) {
  const totalComm = tenant.commission ?? 0;
  const paid = tenant.paid ?? 0;
  const bal = tenant.pendingBalance ?? Math.max(0, totalComm - paid);

  const defaultMethod = meta?.defaults?.paymentMethod || meta?.paymentMethods?.[0]?.id || "";
  const [amt, setAmt] = useState(String(Math.round(bal)));
  const [method, setMethod] = useState(defaultMethod);
  const [txnNo, setTxnNo] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  // Which property pays the commission. Most commissions are paid from head
  // office, so preselect a property named like that if there is one; otherwise
  // the admin must choose.
  const [propId, setPropId] = useState(() => {
    const head = properties.find(p => /head\s*office/i.test(p.name || ""));
    return head ? String(head.id) : "";
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const paymentMethods = meta?.paymentMethods || [];

  const sub = async () => {
    const a = parseFloat(amt);
    if (!a || a <= 0 || !propId) return;
    setLoading(true);
    setError(null);
    try {
      await onRecord({ tenantId: tenant.id, amt: a, date, method, propertyId: propId, transactionNumber: method === "bank" ? txnNo : "" });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to record broker payment.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>{tenant.name} — Broker Commission</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10 }}>
          {[["Total Commission", AED(totalComm), T.gold], ["Already Paid", AED(paid), T.g], ["Pending Balance", AED(bal), bal > 0 ? T.a : T.g]].map(([l, v, c]) => (
            <div key={l} style={{ textAlign: "center", background: T.cbg, borderRadius: 8, padding: "8px 10px" }}>
              <div style={{ fontSize: 10, color: T.muted }}>{l}</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: c }}>{v}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
        <FL label="Amount to Pay (AED)" half>
          <input style={s.inp} type="number" value={amt} onChange={e => setAmt(e.target.value)} placeholder={`Up to ${AED(bal)}`}/>
        </FL>
        <FL label="Date" half>
          <input style={s.inp} type="date" value={date} onChange={e => setDate(e.target.value)}/>
        </FL>
        <FL label="Paid From (Property)">
          <select style={{ ...s.sel, width: "100%" }} value={propId} onChange={e => setPropId(e.target.value)}>
            <option value="">Select property…</option>
            {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div style={{ fontSize: 10, color: T.muted, marginTop: 4 }}>The expense is recorded against this property.</div>
        </FL>
        <FL label="Method">
          <div style={{ display: "flex", gap: 8 }}>
            {paymentMethods.map(pm => {
              const active = method === pm.id;
              const isCash = pm.id === "cash";
              const col = isCash ? T.g : T.b;
              return (
                <button
                  key={pm.id}
                  onClick={() => setMethod(pm.id)}
                  style={{
                    ...s.btn,
                    flex: 1,
                    background: active ? `${col}22` : "rgba(0,0,0,0.06)",
                    color: active ? col : T.muted,
                    border: `1px solid ${active ? col : T.bdr}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 5
                  }}
                >
                  {isCash ? <Wallet size={13}/> : <Landmark size={13}/>}
                  {pm.label}
                </button>
              );
            })}
          </div>
        </FL>
        <div style={{ flex: "0 0 100%" }}>
          <TxnNoField method={method} value={txnNo} onChange={setTxnNo}/>
        </div>
      </div>
      {parseFloat(amt) > 0 && parseFloat(amt) < bal && (
        <div style={{ background: `${T.a}18`, border: `1px solid ${T.a}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.a }}>
          Partial payment — remaining {AED(bal - parseFloat(amt))} will remain as Pending Balance.
        </div>
      )}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button onClick={sub} disabled={loading || !parseFloat(amt) || !propId} style={{ ...s.btn, background: parseFloat(amt) && propId ? T.gold : "rgba(0,0,0,0.1)", color: parseFloat(amt) && propId ? "#FFF" : T.muted, display: "flex", alignItems: "center", gap: 5 }}>
          <HandCoins size={13}/>{loading ? "Recording…" : "Record Payment"}
        </button>
      </div>
    </div>
  );
}

// ─── ADD PROPERTY MODAL ────────────────────────────────────────────────────
export function AddPropertyModal({ meta, onClose, onAdd }) {
  const [groupOptions, setGroupOptions] = useState(meta?.propertyGroups || []);
  const [typeOptions, setTypeOptions] = useState(meta?.propertyTypes || []);
  const [loadingMeta, setLoadingMeta] = useState(false);

  const [f, setF] = useState({
    name: "",
    addr: "",
    type: "",
    group: ""
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    if (meta?.propertyGroups?.length) setGroupOptions(meta.propertyGroups);
    if (meta?.propertyTypes?.length) setTypeOptions(meta.propertyTypes);

    if (!meta?.propertyGroups?.length || !meta?.propertyTypes?.length) {
      setLoadingMeta(true);
      api.getMeta()
        .then(res => {
          if (active && res) {
            if (res.propertyGroups) setGroupOptions(res.propertyGroups);
            if (res.propertyTypes) setTypeOptions(res.propertyTypes);
          }
        })
        .catch(err => console.error("Failed to load property metadata from backend:", err))
        .finally(() => {
          if (active) setLoadingMeta(false);
        });
    }

    return () => { active = false; };
  }, [meta]);

  const sub = async () => {
    if (!f.name) return;
    setLoading(true);
    setError(null);
    try {
      await onAdd({
        name: f.name.trim(),
        address: f.addr?.trim() || "",
        group_id: f.group || null,
        property_type_id: f.type
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to add property.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
        <FL label="Name" half>
          <input style={s.inp} value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))} placeholder="Property Name"/>
        </FL>
        <FL label="Group / Portfolio" half>
          <select style={{ ...s.sel, width: "100%" }} value={f.group} onChange={e => setF(x => ({ ...x, group: e.target.value }))}>
            <option value="">{loadingMeta ? "Loading portfolios…" : "Select Group / Portfolio"}</option>
            {groupOptions.map(g => (
              <option key={g.id || g._id || g.value || g} value={g.id || g._id || g.value || g}>
                {g.label || g.name || g.id || g}
              </option>
            ))}
          </select>
        </FL>
        <FL label="Type" half>
          <select style={{ ...s.sel, width: "100%" }} value={f.type} onChange={e => setF(x => ({ ...x, type: e.target.value }))}>
            <option value="">{loadingMeta ? "Loading types…" : "Select Type"}</option>
            {typeOptions.map(t => (
              <option key={t.id || t._id || t.value || t} value={t.id || t._id || t.value || t}>
                {t.label || t.name || t.id || t}
              </option>
            ))}
          </select>
        </FL>
        <FL label="Address">
          <input style={s.inp} value={f.addr} onChange={e => setF(x => ({ ...x, addr: e.target.value }))} placeholder="Address"/>
        </FL>
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button onClick={sub} disabled={loading || !f.name} style={{ ...s.btn, background: f.name ? T.gold : "rgba(0,0,0,0.1)", color: f.name ? "#FFF" : T.muted, display: "flex", alignItems: "center", gap: 5 }}>
          {loading ? "Adding…" : "Add Property"}
        </button>
      </div>
    </div>
  );
}

// ─── ADD ROOM MODAL ───────────────────────────────────────────────────────
export function AddRoomModal({ properties = [], meta, onClose, onAdd }) {
  const roomTypes = meta?.roomTypes || [];
  const roomTerms = meta?.roomTerms || [];
  const defaultFloor = meta?.defaults?.roomFloor ? String(meta.defaults.roomFloor) : "";
  const defaultTerm = meta?.defaults?.roomTerm || roomTerms[0]?.id || "";
  const defaultType = meta?.defaults?.roomType || roomTypes[0]?.id || "";

  const [f, setF] = useState({
    propId: "",
    no: "",
    fl: defaultFloor,
    type: defaultType,
    rent: "",
    term: defaultTerm,
    assets: ""
  });
  const [discounts, setDiscounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const ok = f.propId && f.no && f.rent && f.type;

  const toApiDiscountPeriods = (items) =>
    (items || [])
      .filter(d => d.fromMonth && d.toMonth && d.discountedRent !== "" && d.discountedRent != null)
      .map(d => ({
        from_month: d.fromMonth,
        to_month: d.toMonth,
        discounted_rent: d.discountedRent,
        note: d.note || ""
      }));

  const sub = async () => {
    if (!ok) return;
    setLoading(true);
    setError(null);
    try {
      await onAdd({
        property: f.propId,
        number: f.no,
        fl: parseInt(f.fl, 10) || 1,
        floor: parseInt(f.fl, 10) || 1,
        room_type: f.type,
        rent: parseInt(f.rent, 10),
        term: f.term,
        rent_term: f.term,
        assets: f.assets.split(",").map(a => a.trim()).filter(Boolean),
        discountSchedule: discounts,
        discount_periods: toApiDiscountPeriods(discounts)
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to create room.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
        <FL label="Property">
          <select style={{ ...s.sel, width: "100%" }} value={f.propId} onChange={e => setF(x => ({ ...x, propId: e.target.value }))}>
            <option value="">Select property…</option>
            {properties.map(p => (
              <option key={p.id} value={p.id}>{p.name} ({p.group?.name || "General"})</option>
            ))}
          </select>
        </FL>
        <FL label="Room No." half>
          <input style={s.inp} value={f.no} onChange={e => setF(x => ({ ...x, no: e.target.value }))} placeholder="e.g. 301"/>
        </FL>
        <FL label="Floor" half>
          <input style={s.inp} type="number" value={f.fl} onChange={e => setF(x => ({ ...x, fl: e.target.value }))} placeholder="Floor number"/>
        </FL>
        <FL label="Room Type" half>
          <select style={{ ...s.sel, width: "100%" }} value={f.type} onChange={e => setF(x => ({ ...x, type: e.target.value }))}>
            <option value="">Select room type…</option>
            {roomTypes.map(t => <option key={t.id || t} value={t.id || t}>{t.label || t.name || t}</option>)}
          </select>
        </FL>
        <FL label="Listed Rent (AED)" half>
          <input style={s.inp} type="number" value={f.rent} onChange={e => setF(x => ({ ...x, rent: e.target.value }))} placeholder="0"/>
        </FL>
        <FL label="Term" half>
          <select style={{ ...s.sel, width: "100%" }} value={f.term} onChange={e => setF(x => ({ ...x, term: e.target.value }))}>
            {roomTerms.map(tm => <option key={tm.id || tm} value={tm.id || tm}>{tm.label || tm}</option>)}
          </select>
        </FL>
        <FL label="Assets (comma-separated)">
          <input style={s.inp} value={f.assets} onChange={e => setF(x => ({ ...x, assets: e.target.value }))} placeholder="King Bed, AC, Smart TV…"/>
        </FL>
      </div>
      <FL label="Discount Schedule — offer discounted rent for initial months (optional)">
        <DiscountSchedEditor items={discounts} onChange={setDiscounts} baseRent={parseInt(f.rent, 10) || 0} meta={meta}/>
      </FL>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button onClick={sub} disabled={loading || !ok} style={{ ...s.btn, background: ok ? T.gold : "rgba(0,0,0,0.1)", color: ok ? "#FFF" : T.muted, display: "flex", alignItems: "center", gap: 5 }}>
          <Plus size={13}/>{loading ? "Adding…" : "Add Room"}
        </button>
      </div>
    </div>
  );
}

// ─── ADD TENANT MODAL ─────────────────────────────────────────────────────
export function AddTenantModal({ rooms = [], tens = [], properties = [], meta, onClose, onAdd }) {
  const idTypes = meta?.idTypes || [];
  const docTypes = meta?.documentTypes || [];
  const defaultIdT = meta?.defaults?.idType || idTypes[0]?.id || "";

  const [step, setStep] = useState(1);
  const [f, setF] = useState({
    propId: "",
    roomId: "",
    name: "",
    ph: "",
    em: "",
    idT: defaultIdT,
    idN: "",
    ci: "",
    adv: "",
    br: "",
    fm: "",
    broker: "",
    docs: []
  });
  const [discounts, setDiscounts] = useState([]);
  // Auto-calculated first-month invoice from the backend's rent engine
  // (monthly rooms only; null for weekly/daily rooms or while loading).
  const [firstMonth, setFirstMonth] = useState(null);
  const [dupErr, setDupErr] = useState("");
  const [checkingId, setCheckingId] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const selRoom = rooms.find(r => String(r.id) === String(f.roomId));
  // An occupied room is listed only when its current tenant has a check-out
  // date, and it can then be booked only for a check-in date after that date.
  // Occupied rooms with no check-out date are hidden (the backend still rejects
  // them with "The room is occupied by another tenant.").
  // A tenant with a scheduled room shift leaves this room on the shifting date, so they
  // do NOT block it indefinitely even without a check-out date: their last day here is the
  // day before the shift (or their check-out, if earlier).
  const dayBefore = iso => {
    const d = new Date(`${iso}T00:00:00`);
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const lastDayInRoom = t => {
    const co = t.co ? String(t.co).slice(0, 10) : null;
    const sh = t.scheduledShift?.date ? dayBefore(String(t.scheduledShift.date).slice(0, 10)) : null;
    if (co && sh) return co < sh ? co : sh;
    return co || sh; // null = open-ended
  };
  const hasOpenEndedTenant = roomId =>
    tens.some(t => String(t.room) === String(roomId) && t.st === "active" && !lastDayInRoom(t));
  // A room a tenant is scheduled to shift INTO is spoken for, so it is not offered as
  // vacant. If that tenant has no check-out date the room is blocked for good (hidden
  // below); otherwise it can only be booked after their check-out.
  const incomingShiftOf = roomId => (rooms.find(r => String(r.id) === String(roomId)) || {}).incomingShift || null;
  const hasOpenEndedIncomingShift = roomId => { const sh = incomingShiftOf(roomId); return !!sh && !sh.tenantCheckOut; };
  const roomOccupiedFor = (roomId, checkIn) => {
    const active = tens.filter(t => String(t.room) === String(roomId) && t.st === "active");
    if (active.some(t => { const last = lastDayInRoom(t); return !last || !checkIn || checkIn <= last; })) return true;
    const sh = incomingShiftOf(roomId);
    return !!sh && (!sh.tenantCheckOut || !checkIn || checkIn <= String(sh.tenantCheckOut).slice(0, 10));
  };
  const pRooms = rooms.filter(r => {
    if (!f.propId) return false;
    if (hasOpenEndedTenant(r.id)) return false;
    if (hasOpenEndedIncomingShift(r.id)) return false;
    const rProp = r.p ?? r.property?.id ?? r.property ?? r.property_id;
    return String(rProp) === String(f.propId);
  });
  const tog = d => setF(x => ({ ...x, docs: x.docs.includes(d) ? x.docs.filter(v => v !== d) : [...x.docs, d] }));

  // Advance (security deposit) is mandatory on a new booking.
  const advValid = parseFloat(f.adv) > 0;
  const listedRent = selRoom ? selRoom.rent : 0;
  // Agreed rent is not editable on a new booking - it is always the room's listed rent.
  const agreedRent = listedRent;
  const disc = listedRent - agreedRent;

  // Real broker rows from the backend (apps.brokers.models.Broker via MetaView) -
  // every broker on file, including ones with no tenancy yet, not just
  // whichever names happen to be on the tenants currently loaded here.
  const brokerSuggestions = meta?.brokers || [];
  const phoneValid = validatePhone(f.ph);

  const goStep3 = async () => {
    setDupErr("");
    if (!validatePhone(f.ph)) return;
    if (f.roomId && roomOccupiedFor(f.roomId, f.ci)) {
      setDupErr("The room is occupied by another tenant.");
      return;
    }
    if (!advValid) {
      setDupErr("Advance amount is required.");
      return;
    }
    if (!isKnownBroker(f.broker, brokerSuggestions)) {
      setDupErr(`Broker "${f.broker.trim()}" does not exist. Pick one from the list, or create it on the Brokers page first.`);
      return;
    }
    if (f.idT === "Emirates ID" && f.idN) {
      setCheckingId(true);
      try {
        const check = await api.checkEmiratesId(f.idN);
        if (check?.exists) {
          setDupErr(`Emirates ID already registered to ${check.tenant?.name || "another tenant"}.`);
          setCheckingId(false);
          return;
        }
      } catch {
        // Continue if check endpoint is unavailable
      } finally {
        setCheckingId(false);
      }
    }
    setStep(3);
  };

  // On the Confirm step, ask the backend what the first month's rent invoice
  // will be (same engine that bills it on approval: prorated for a mid-month
  // check-in, discount schedule applied) so it can be shown and edited here.
  const discountKey = JSON.stringify(discounts);
  useEffect(() => {
    if (step !== 3 || !selRoom || !f.ci || !(agreedRent > 0)) { setFirstMonth(null); return; }
    let cancelled = false;
    api.previewRentPlan({ ci: f.ci, co: null, agreedRent, discountSchedule: discounts, roomId: selRoom.id })
      .then(r => { if (!cancelled) setFirstMonth(r.firstMonth); })
      .catch(() => { if (!cancelled) setFirstMonth(null); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, f.ci, agreedRent, discountKey, selRoom?.id]);

  const fmAmount = firstMonth ? (f.fm !== "" && !isNaN(parseFloat(f.fm)) ? parseFloat(f.fm) : firstMonth.auto) : null;

  const submit = async () => {
    if (!advValid) { setSubmitError("Advance amount is required."); return; }
    setLoading(true);
    setSubmitError(null);
    try {
      await onAdd({
        room: f.roomId,
        // '' = leave auto-calculated; only sent as a number when the user edited it.
        fm: firstMonth && f.fm !== "" && !isNaN(parseFloat(f.fm)) ? parseFloat(f.fm) : null,
        p: f.propId,
        name: f.name,
        ph: f.ph,
        em: f.em,
        idT: f.idT,
        idN: f.idN,
        ci: f.ci,
        adv: parseInt(f.adv, 10) || 0,
        br: agreedRent,
        broker: f.broker,
        discountSchedule: discounts,
        docs: f.docs
      });
      onClose();
    } catch (err) {
      const fe = err?.response?.data?.errors;
      setSubmitError(err?.response?.data?.message || (fe?.first_month_rent && [].concat(fe.first_month_rent)[0]) || "Failed to submit tenant booking.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {submitError && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {submitError}
        </div>
      )}

      <div style={{ display: "flex", gap: 6, marginBottom: 20 }}>
        {["Select Room", "Tenant Info", "Confirm"].map((st, i) => (
          <div key={st} style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <div style={{ width: 22, height: 22, borderRadius: "50%", background: step > i + 1 ? T.g : step === i + 1 ? T.gold : "rgba(0,0,0,0.1)", color: "#FFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700 }}>
              {step > i + 1 ? "✓" : i + 1}
            </div>
            <span style={{ fontSize: 12, color: step === i + 1 ? T.txt : T.muted }}>{st}</span>
            {i < 2 && <ChevronRight size={11} color={T.muted}/>}
          </div>
        ))}
      </div>

      {step === 1 && (
        <div>
          <FL label="Property">
            <select style={{ ...s.sel, width: "100%" }} value={f.propId} onChange={e => setF(x => ({ ...x, propId: e.target.value, roomId: "" }))}>
              <option value="">Select property…</option>
              {properties.map(p => (
                <option key={p.id} value={p.id}>{p.name} ({p.group?.name || "General"})</option>
              ))}
            </select>
          </FL>
          {f.propId && (
            <FL label="Room">
              <select
                style={{ ...s.sel, width: "100%", marginBottom: 12 }}
                value={f.roomId}
                onChange={e => {
                  const rId = e.target.value;
                  const found = rooms.find(r => String(r.id) === String(rId));
                  setF(x => ({ ...x, roomId: rId, br: found ? String(found.rent) : x.br }));
                }}
              >
                <option value="">Select room from dropdown…</option>
                {pRooms.map(r => {
                  const rNo = r.no ?? r.number ?? r.room_number ?? "—";
                  const rType = typeof r.type === 'object' ? (r.type?.name || r.type?.label || r.type?.code) : (r.type || "Standard");
                  return (
                    <option key={r.id} value={r.id}>
                      Room {rNo} ({rType}) — {AED(r.rent)}
                    </option>
                  );
                })}
              </select>
              {pRooms.length === 0 ? (
                <p style={{ fontSize: 12, color: T.muted, fontStyle: "italic", margin: "4px 0" }}>No rooms found for this property.</p>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
                  {pRooms.map(r => {
                    const baseEs = (typeof r.effectiveStatus === 'object' ? (r.effectiveStatus?.id || r.effectiveStatus?.name) : r.effectiveStatus)
                      || (typeof r.status === 'object' ? (r.status?.id || r.status?.name) : r.status)
                      || "vacant";
                    const es = r.incomingShift && baseEs === "vacant" ? "booked" : baseEs;
                    const sc = SC[es] || (es === "booked" ? SC.occupied : null) || T.muted;
                    const activeCt = r.activeTenantsCount ?? (tens.filter(t => String(t.room) === String(r.id) && t.st === "active").length);
                    const roomType = typeof r.type === 'object' ? (r.type?.name || r.type?.label || r.type?.code) : (r.type || "Standard");
                    const roomNo = r.no ?? r.number ?? r.room_number ?? "—";

                    return (
                      <div
                        key={r.id}
                        onClick={() => setF(x => ({ ...x, roomId: r.id, br: String(r.rent) }))}
                        style={{
                          padding: 10,
                          border: `1px solid ${String(f.roomId) === String(r.id) ? T.gold : T.bdr}`,
                          borderRadius: 8,
                          cursor: "pointer",
                          background: String(f.roomId) === String(r.id) ? `${T.gold}18` : "transparent"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <div style={{ fontSize: 13, fontWeight: 700 }}>Rm {roomNo}</div>
                          <span style={{ ...s.pill, background: `${sc}22`, color: sc, fontSize: 9 }}>{es}</span>
                        </div>
                        <div style={{ fontSize: 10, color: T.muted }}>{roomType}</div>
                        <div style={{ fontSize: 12, color: T.gold }}>{AED(r.rent)} <span style={{ fontSize: 9, color: T.muted }}>Listed</span></div>
                        {activeCt > 0 && <div style={{ fontSize: 10, color: T.b, marginTop: 2 }}>{activeCt} tenant{activeCt > 1 ? "s" : ""}</div>}
                        {(() => {
                          const cur = tens.filter(t => String(t.room) === String(r.id) && t.st === "active");
                          if (!cur.length) return null;
                          const shifting = cur.filter(t => t.scheduledShift?.date);
                          if (shifting.length) {
                            const on = shifting.map(t => String(t.scheduledShift.date).slice(0, 10)).sort().pop();
                            return <div style={{ fontSize: 9, color: T.r, marginTop: 2 }}>{`Tenant shifting out · free from ${fmt(on)}`}</div>;
                          }
                          const last = cur.map(t => String(t.co).slice(0, 10)).sort().pop();
                          return <div style={{ fontSize: 9, color: T.r, marginTop: 2 }}>{`Free after ${fmt(last)}`}</div>;
                        })()}
                        {r.incomingShift?.tenantCheckOut && <div style={{ fontSize: 9, color: T.r, marginTop: 2 }}>{`Reserved for a room shift · free after ${fmt(String(r.incomingShift.tenantCheckOut).slice(0, 10))}`}</div>}
                        {(r.discountSchedule || []).length > 0 && <div style={{ fontSize: 9, color: "#EC4899", marginTop: 2 }}>Discount available</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </FL>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
            <button onClick={() => setStep(2)} disabled={!f.propId || !f.roomId} style={{ ...s.btn, background: f.propId && f.roomId ? T.gold : "rgba(0,0,0,0.1)", color: f.propId && f.roomId ? "#FFF" : T.muted }}>
              Next →
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <FL label="Returning tenant?">
            <TenantTypeahead onPick={picked => { setF(x => ({ ...x, ...picked })); setDupErr(""); }} />
          </FL>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
            <FL label="Full Name" half><input style={s.inp} value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))} placeholder="Full name"/></FL>
            <FL label="Phone" half>
              <input style={s.inp} type="tel" inputMode="tel" value={f.ph} onChange={e => setF(x => ({ ...x, ph: e.target.value }))} placeholder="+971 …"/>
              {f.ph && !phoneValid && <div style={{ color: T.r, fontSize: 11, marginTop: 4 }}>Enter a valid phone number.</div>}
            </FL>
            <FL label="Email" half><input style={s.inp} value={f.em} onChange={e => setF(x => ({ ...x, em: e.target.value }))} placeholder="email@example.com"/></FL>
            <FL label="ID Type" half>
              <select style={{ ...s.sel, width: "100%" }} value={f.idT} onChange={e => setF(x => ({ ...x, idT: e.target.value, idN: "" }))}>
                {idTypes.map(t => <option key={t.id || t} value={t.id || t}>{t.label || t}</option>)}
              </select>
            </FL>
            <FL label="ID Number" half>
              <input style={s.inp} value={f.idN} onChange={e => { setF(x => ({ ...x, idN: e.target.value })); setDupErr(""); }} placeholder={f.idT === "Emirates ID" ? "784-XXXX-XXXXXXX-X" : "ID number"}/>
            </FL>
            {dupErr && (
              <div style={{ flex: "0 0 100%", background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 12, fontSize: 12, color: T.r }}>
                {dupErr}
              </div>
            )}
            <FL label="Advance (AED) *" half><input style={s.inp} type="number" min="1" value={f.adv} onChange={e => setF(x => ({ ...x, adv: e.target.value }))} placeholder="Required"/></FL>
            <FL label="Check-In" half><input style={s.inp} type="date" value={f.ci} onChange={e => { setF(x => ({ ...x, ci: e.target.value })); setDupErr(""); }}/></FL>
          </div>
          <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: T.muted, marginBottom: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Rent Details</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: 11, color: T.muted, marginBottom: 4 }}>Listed Rent (room rate)</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: T.dim }}>
                  {selRoom ? AED(selRoom.rent) : "—"} <span style={{ fontSize: 10, color: T.muted }}>/ {typeof selRoom?.term === 'object' ? (selRoom?.term?.label || selRoom?.term?.name) : (selRoom?.term || 'monthly')}</span>
                </div>
              </div>
              <div>
                <FL label="Agreed Rent (AED)">
                  {/* Read-only: a new booking always starts at the room's listed rent. */}
                  <input
                    style={{ ...s.inp, background: "rgba(0,0,0,0.04)", color: T.muted, cursor: "not-allowed" }}
                    type="number"
                    value={selRoom ? selRoom.rent : ""}
                    readOnly
                    disabled
                    placeholder="Select a room"
                  />
                </FL>
              </div>
            </div>
            {disc > 0 && (
              <div style={{ background: "#EC489918", border: "1px solid #EC489944", borderRadius: 8, padding: "8px 12px", fontSize: 12, color: "#EC4899", display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
                <Tag size={13}/>Discount of {AED(disc)}/month applied vs listed rent.
              </div>
            )}
            <FL label="Discount Schedule — specific months at different rates (optional)">
              <DiscountSchedEditor items={discounts} onChange={setDiscounts} baseRent={agreedRent} meta={meta}/>
            </FL>
          </div>
          <FL label="Broker Name (optional)">
            <BrokerTypeahead
              value={f.broker}
              onChange={v => setF(x => ({ ...x, broker: v }))}
              suggestions={brokerSuggestions}
              placeholder="Select or type broker name…"
            />
          </FL>
          <FL label="Documents">
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {docTypes.map(d => {
                const docVal = d.label || d.id || d;
                return (
                  <button
                    key={docVal}
                    onClick={() => tog(docVal)}
                    style={{
                      ...s.btn,
                      background: f.docs.includes(docVal) ? `${T.gold}22` : "rgba(0,0,0,0.06)",
                      color: f.docs.includes(docVal) ? T.gold : T.muted,
                      padding: "5px 10px",
                      fontSize: 11,
                      border: `1px solid ${f.docs.includes(docVal) ? T.gold : T.bdr}`
                    }}
                  >
                    {docVal}
                  </button>
                );
              })}
            </div>
          </FL>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button onClick={() => setStep(1)} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>← Back</button>
            <button onClick={goStep3} disabled={checkingId || !f.name || !phoneValid || !advValid} style={{ ...s.btn, background: f.name && phoneValid && advValid ? T.gold : "rgba(0,0,0,0.1)", color: f.name && phoneValid && advValid ? "#FFF" : T.muted }}>
              {checkingId ? "Validating…" : "Review →"}
            </button>
          </div>
        </div>
      )}

      {step === 3 && selRoom && (
        <div>
          <div style={{ background: T.bg, borderRadius: 10, padding: 16, marginBottom: 12 }}>
            <div style={{ fontWeight: 600, marginBottom: 10, color: T.gold, fontSize: 13 }}>Booking Summary</div>
            {[
              ["Property", properties.find(p => p.id === f.propId)?.name],
              ["Room", `${selRoom.no} (${selRoom.type})`],
              ["Listed Rent", `${AED(selRoom.rent)} / ${selRoom.term}`],
              ["Agreed Rent", `${AED(agreedRent)} / ${selRoom.term}`],
              ...(fmAmount != null ? [["First Month Rent", AED(fmAmount)]] : []),
              ...(disc > 0 ? [[`Discount / ${selRoom.term}`, AED(disc)]] : []),
              ...(f.broker ? [["Broker", `${f.broker}${brokerSuggestions.some(b => (b.name ?? b) === f.broker && b.isStaff) ? ' (Staff)' : ''}`]] : []),
              ["Tenant", f.name],
              ["Phone", f.ph],
              ["Check-In", fmt(f.ci)],
              ["Advance", AED(f.adv)],
              ["Docs", f.docs.join(", ") || "None"]
            ].map(([k, v]) => v ? (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: `1px solid ${T.bdr}`, fontSize: 13 }}>
                <span style={{ color: T.muted }}>{k}</span>
                <span style={{ fontWeight: 600, color: k.startsWith("Discount") ? "#EC4899" : T.txt }}>{v}</span>
              </div>
            ) : null)}
            {discounts.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 10, color: T.muted, marginBottom: 5, fontWeight: 600, textTransform: "uppercase" }}>Discount Schedule</div>
                {discounts.map((d, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", borderBottom: `1px solid ${T.bdr}`, fontSize: 12 }}>
                    <span style={{ color: T.muted }}>{fmtMon(d.fromMonth)}{d.fromMonth !== d.toMonth ? ` – ${fmtMon(d.toMonth)}` : ""}</span>
                    <span style={{ fontWeight: 600, color: T.gold }}>{AED(d.discountedRent)}/mo</span>
                    <span style={{ color: "#EC4899" }}>Saving: {AED(agreedRent - parseFloat(d.discountedRent || 0))}/mo</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ background: T.bg, borderRadius: 10, padding: 16, marginBottom: 14 }}>
            <div style={{ fontWeight: 600, marginBottom: 10, color: T.gold, fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
              <Layers size={13}/>Invoices on Approval
            </div>
            {parseFloat(f.adv) > 0 && (
              <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: `1px solid ${T.bdr}`, fontSize: 12 }}>
                <span style={{ color: T.muted }}>Advance / deposit — due {fmt(f.ci)}</span>
                <span style={{ fontWeight: 600 }}>{AED(f.adv)}</span>
              </div>
            )}
            {firstMonth ? (
              <div style={{ padding: "8px 0 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: 12 }}>
                  <span style={{ color: T.muted }}>
                    First month rent — {firstMonth.label} · due {fmt(firstMonth.due)}
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ color: T.muted, fontSize: 11 }}>AED</span>
                    <input
                      style={{ ...s.inp, width: 110, padding: "6px 8px", fontWeight: 600, textAlign: "right" }}
                      type="number"
                      min="0"
                      value={f.fm}
                      onChange={e => setF(x => ({ ...x, fm: e.target.value }))}
                      placeholder={String(firstMonth.auto)}
                    />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, color: T.muted, marginTop: 6 }}>
                  <span>
                    Auto-calculated: {AED(firstMonth.auto)}{firstMonth.prorated ? " (partial month)" : ""}. Change it to bill a different amount for this first month only — later months stay at the agreed rent.
                  </span>
                  {f.fm !== "" && (
                    <button type="button" onClick={() => setF(x => ({ ...x, fm: "" }))} style={{ background: "none", border: "none", color: T.b, cursor: "pointer", fontSize: 11, whiteSpace: "nowrap", marginLeft: 8 }}>Reset</button>
                  )}
                </div>
                <div style={{ fontSize: 11, color: T.muted, marginTop: 6 }}>
                  This invoice appears in Receivables as rent once the booking is approved. Later months are billed automatically at the agreed rent.
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12, color: T.muted, padding: "8px 0 0" }}>
                Rent invoices are generated automatically at the agreed rent once the booking is approved.
              </div>
            )}
          </div>
          <div style={{ background: `${T.b}15`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.b }}>
            Requires Super Admin approval before room is marked occupied.
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button onClick={() => setStep(2)} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>← Back</button>
            <button onClick={submit} disabled={loading} style={{ ...s.btn, background: T.b, color: "#fff", display: "flex", alignItems: "center", gap: 6 }}>
              <UserPlus size={13}/>{loading ? "Submitting…" : "Submit for Approval"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── ROOM DETAIL MODAL ────────────────────────────────────────────────────
export function RoomDetailModal({ room, tens = [], pays = [], properties = [], user, setMod, onDelete, onClose }) {
  if (!room) return null;
  const canEdit = can(user, 'rooms.edit');
  const canDelete = can(user, 'rooms.delete');
  const canViewFinancials = can(user, 'revenue.view');
  const [deleting, setDeleting] = useState(false);

  const safeTens = Array.isArray(tens) ? tens : [];
  const safePays = Array.isArray(pays) ? pays : [];
  const current = safeTens.filter(t => t.room === room.id && t.st === "active");
  const history = safeTens.filter(t => t.room === room.id && t.st === "checked_out");
  const es = (typeof room.effectiveStatus === 'object' ? (room.effectiveStatus?.id || room.effectiveStatus?.name) : room.effectiveStatus)
    || (typeof room.status === 'object' ? (room.status?.id || room.status?.name) : room.status)
    || "vacant";
  const ps = safePays.filter(p => p.room === room.id).slice(-8).reverse();
  const ds = Array.isArray(room.discountSchedule) ? room.discountSchedule : (Array.isArray(room.discount_schedule) ? room.discount_schedule : []);

  const roomPropId = room.p ?? room.property?.id ?? room.property ?? room.property_id;
  const propName = room.propertyName || properties.find(p => String(p.id) === String(roomPropId))?.name || "—";
  const roomType = typeof room.type === 'object' ? (room.type?.name || room.type?.label || room.type?.code) : (room.type || "Standard");
  const roomTerm = typeof room.term === 'object' ? (room.term?.label || room.term?.name || room.term?.id) : (room.term || "Monthly");
  const roomNo = room.no ?? room.number ?? room.room_number ?? "—";
  const roomFloor = room.fl ?? room.floor ?? "—";

  const handleDelete = async () => {
    if (!window.confirm(`Delete Room ${roomNo}? This cannot be undone. (Rooms with any tenant history can't be deleted.)`)) return;
    setDeleting(true);
    try {
      await onDelete?.(room.id);
      onClose?.();
    } catch {
      // error surfaced via the App-level actionError banner
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      {(canEdit || canDelete) && (
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 10 }}>
          {canEdit && (
            <button onClick={() => setMod("editRoom", room)} style={{ ...s.btn, background: "rgba(25,103,253,0.15)", color: T.gold, padding: "5px 10px", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}>
              ✏ Edit
            </button>
          )}
          {canDelete && (
            <DeleteBtn onClick={handleDelete} disabled={deleting} label="Delete" title="Delete room"/>
          )}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
        <div style={{ background: T.bg, borderRadius: 10, padding: 14 }}>
          {[
            ["Number", roomNo],
            ["Property", propName],
            ["Type", roomType],
            ["Floor", `Floor ${roomFloor}`],
            ["Listed Rent", `${AED(room.rent)} / ${roomTerm}`],
            ["Status", es]
          ].map(([k, v]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: `1px solid ${T.bdr}`, fontSize: 12 }}>
              <span style={{ color: T.muted }}>{k}</span>
              <span style={{ fontWeight: 600, color: k === "Status" ? (SC[es] || T.txt) : T.txt }}>{v}</span>
            </div>
          ))}
        </div>
        <div style={{ background: T.bg, borderRadius: 10, padding: 14 }}>
          <div style={{ fontSize: 10, color: T.muted, marginBottom: 8, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Assets</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
            {(Array.isArray(room.assets) ? room.assets : []).map((a, idx) => {
              const aLabel = typeof a === 'object' ? (a.name || a.label || a.id || JSON.stringify(a)) : String(a);
              return <span key={idx} style={{ ...s.pill, background: `${T.b}22`, color: T.b, fontSize: 10 }}>{aLabel}</span>;
            })}
          </div>
        </div>
      </div>
      {ds.length > 0 && (
        <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 12 }}>
          <div style={{ fontSize: 10, color: "#EC4899", marginBottom: 8, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", display: "flex", alignItems: "center", gap: 5 }}>
            <Tag size={11}/>Room Discount Schedule
          </div>
          {ds.map((d, i) => (
            <div key={i} style={{ display: "flex", gap: 12, padding: "6px 0", borderBottom: `1px solid ${T.bdr}`, fontSize: 12, alignItems: "center" }}>
              <span style={{ color: T.muted, minWidth: 100 }}>{fmtMon(d.fromMonth)}{d.fromMonth !== d.toMonth ? ` – ${fmtMon(d.toMonth)}` : ""}</span>
              <span style={{ fontWeight: 700, color: T.gold }}>{AED(d.discountedRent)}/mo</span>
              <span style={{ color: "#EC4899" }}>Saving: {AED(room.rent - parseFloat(d.discountedRent || 0))}/mo</span>
              {d.note && <span style={{ color: T.muted, fontStyle: "italic", fontSize: 11 }}>{d.note}</span>}
            </div>
          ))}
        </div>
      )}
      {current.length > 0 && (
        <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 12 }}>
          <div style={{ fontSize: 10, color: T.muted, marginBottom: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Current Tenants ({current.length})</div>
          {current.map(t => (
            <div key={t.id} style={{ marginBottom: 10, paddingBottom: 10, borderBottom: `1px solid ${T.bdr}` }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
                {[
                  ["Name", t.name],
                  ["Phone", t.ph],
                  ["Check-In", fmt(t.ci)],
                  ["Check-Out", fmt(t.co)],
                  ["Broker", t.broker ? `${t.broker}${t.brokerIsStaff ? ' (Staff)' : ''}` : "—"],
                  ...(canViewFinancials ? [["Agreed Rent", AED(t.br)]] : []),
                  ["Status", t.st]
                ].map(([k, v]) => v ? (
                  <div key={k}>
                    <div style={{ fontSize: 10, color: T.muted }}>{k}</div>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{v}</div>
                  </div>
                ) : null)}
              </div>
            </div>
          ))}
        </div>
      )}
      {history.length > 0 && (
        <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 12 }}>
          <div style={{ fontSize: 10, color: T.muted, marginBottom: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", display: "flex", alignItems: "center", gap: 6 }}>
            <History size={12}/>Past Tenants ({history.length})
          </div>
          {history.map(t => (
            <div key={t.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: `1px solid ${T.bdr}` }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600 }}>{t.name}</div>
                <div style={{ fontSize: 10, color: T.muted }}>{t.idT}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 11, color: T.muted }}>{fmt(t.ci)} – {fmt(t.co)}</div>
                <Badge v="checked_out"/>
              </div>
            </div>
          ))}
        </div>
      )}
      {canViewFinancials && (
        <div style={{ background: T.bg, borderRadius: 10, padding: 14 }}>
          <div style={{ fontSize: 10, color: T.muted, marginBottom: 10, fontWeight: 700, textTransform: "uppercase" }}>Payment History</div>
          {ps.length === 0 && <p style={{ fontSize: 12, color: T.muted }}>No payments.</p>}
          {ps.map(py => (
            <div key={py.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: `1px solid ${T.bdr}` }}>
              <div>
                <div style={{ fontSize: 12 }}>{py.per}</div>
                <div style={{ fontSize: 10, color: T.muted }}>Due {fmt(py.due)}</div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: T.gold }}>{AED(py.amt)}</span>
                <Badge v={py.status}/>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── EDIT MODALS ──────────────────────────────────────────────────────────
export function EditPropertyModal({ property, meta, onClose, onSave }) {
  const [groupOptions, setGroupOptions] = useState(meta?.propertyGroups || []);
  const [typeOptions, setTypeOptions] = useState(meta?.propertyTypes || []);
  const [loadingMeta, setLoadingMeta] = useState(false);

  const [f, setF] = useState({
    name: property.name || "",
    addr: property.address || "",
    type: property.property_type?.id || "",
    group: property.group?.id || ""
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    if (meta?.propertyGroups?.length) setGroupOptions(meta.propertyGroups);
    if (meta?.propertyTypes?.length) setTypeOptions(meta.propertyTypes);

    if (!meta?.propertyGroups?.length || !meta?.propertyTypes?.length) {
      setLoadingMeta(true);
      api.getMeta()
        .then(res => {
          if (active && res) {
            if (res.propertyGroups) setGroupOptions(res.propertyGroups);
            if (res.propertyTypes) setTypeOptions(res.propertyTypes);
          }
        })
        .catch(err => console.error("Failed to load property metadata from backend:", err))
        .finally(() => {
          if (active) setLoadingMeta(false);
        });
    }

    return () => { active = false; };
  }, [meta]);

  const sub = async () => {
    setLoading(true);
    setError(null);
    try {
      await onSave(property.id, {
        name: f.name.trim(),
        address: f.addr?.trim() || "",
        group_id: f.group || null,
        property_type_id: f.type
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to update property.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <FL label="Name"><input style={s.inp} value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))}/></FL>
      <FL label="Group / Portfolio">
        <select style={{ ...s.sel, width: "100%" }} value={f.group} onChange={e => setF(x => ({ ...x, group: e.target.value }))}>
          <option value="">{loadingMeta ? "Loading portfolios…" : "Select Group / Portfolio"}</option>
          {groupOptions.map(g => (
            <option key={g.id || g._id || g.value || g} value={g.id || g._id || g.value || g}>{g.label || g.name || g.id || g}</option>
          ))}
        </select>
      </FL>
      <FL label="Address"><input style={s.inp} value={f.addr} onChange={e => setF(x => ({ ...x, addr: e.target.value }))}/></FL>
      <FL label="Type">
        <select style={{ ...s.sel, width: "100%" }} value={f.type} onChange={e => setF(x => ({ ...x, type: e.target.value }))}>
          <option value="">{loadingMeta ? "Loading types…" : "Select Type"}</option>
          {typeOptions.map(t => (
            <option key={t.id || t._id || t.value || t} value={t.id || t._id || t.value || t}>{t.label || t.name || t.id || t}</option>
          ))}
        </select>
      </FL>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>Cancel</button>
        <button onClick={sub} disabled={loading} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}>
          <CheckCircle size={13}/>{loading ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

export function EditRoomModal({ room, properties = [], meta, onClose, onSave }) {
  const roomTypes = meta?.roomTypes || [];
  const roomTerms = meta?.roomTerms || [];

  // Resolve the room type to its UUID (the API needs the id, not the name like "2bhk").
  const rawType = (() => {
    if (room?.typeId) return room.typeId;
    const cur = typeof room?.type === 'object' ? (room.type?.id || room.type?.name) : (room?.type || room?.room_type || "");
    const match = roomTypes.find(t => String(t.id) === String(cur) || String(t.label || t.name) === String(cur));
    return match ? match.id : cur;
  })();
  const rawTerm = typeof room?.term === 'object' ? (room.term?.id || room.term?.label) : (room?.term || "");
  const rawProperty = room?.p ?? room?.property?.id ?? (typeof room?.property === 'object' ? room.property?.id : room?.property) ?? room?.property_id ?? "";
  const rawAssets = Array.isArray(room?.assets)
    ? room.assets.map(a => typeof a === 'object' ? (a.name || a.label || a.id) : String(a)).join(", ")
    : (room?.assets || "");

  const [f, setF] = useState({
    propId: rawProperty,
    no: room?.no ?? room?.number ?? "",
    fl: room?.fl ?? room?.floor ?? 1,
    type: rawType,
    rent: room?.rent ?? 0,
    term: rawTerm,
    assets: rawAssets
  });
  const [discounts, setDiscounts] = useState(room?.discountSchedule || room?.discount_schedule || []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const toApiDiscountPeriods = (items) =>
    (items || [])
      .filter(d => d.fromMonth && d.toMonth && d.discountedRent !== "" && d.discountedRent != null)
      .map(d => ({
        from_month: d.fromMonth,
        to_month: d.toMonth,
        discounted_rent: d.discountedRent,
        note: d.note || ""
      }));

  const sub = async () => {
    setLoading(true);
    setError(null);
    try {
      await onSave(room.id, {
        property: f.propId,
        number: f.no,
        no: f.no,
        floor: parseInt(f.fl, 10) || 1,
        fl: parseInt(f.fl, 10) || 1,
        room_type: f.type,
        type: f.type,
        rent: parseInt(f.rent, 10) || 0,
        term: f.term,
        rent_term: f.term,
        assets: f.assets.split(",").map(a => a.trim()).filter(Boolean),
        discountSchedule: discounts,
        discount_schedule: discounts,
        discount_periods: toApiDiscountPeriods(discounts)
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to update room.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
        <FL label="Property">
          <select style={{ ...s.sel, width: "100%" }} value={f.propId} onChange={e => setF(x => ({ ...x, propId: e.target.value }))}>
            <option value="">Select property…</option>
            {properties.map(p => (
              <option key={p.id} value={p.id}>{p.name} ({p.group?.name || "General"})</option>
            ))}
          </select>
        </FL>
        <FL label="Room No." half><input style={s.inp} value={f.no} onChange={e => setF(x => ({ ...x, no: e.target.value }))}/></FL>
        <FL label="Floor" half><input style={s.inp} type="number" value={f.fl} onChange={e => setF(x => ({ ...x, fl: e.target.value }))}/></FL>
        <FL label="Room Type" half>
          <select style={{ ...s.sel, width: "100%" }} value={f.type} onChange={e => setF(x => ({ ...x, type: e.target.value }))}>
            {roomTypes.map(t => <option key={t.id || t} value={t.id || t}>{t.label || t.name || t}</option>)}
          </select>
        </FL>
        <FL label="Listed Rent (AED)" half><input style={s.inp} type="number" value={f.rent} onChange={e => setF(x => ({ ...x, rent: e.target.value }))}/></FL>
        <FL label="Term" half>
          <select style={{ ...s.sel, width: "100%" }} value={f.term} onChange={e => setF(x => ({ ...x, term: e.target.value }))}>
            {roomTerms.map(tm => <option key={tm.id || tm} value={tm.id || tm}>{tm.label || tm}</option>)}
          </select>
        </FL>
        <FL label="Assets"><input style={s.inp} value={f.assets} onChange={e => setF(x => ({ ...x, assets: e.target.value }))}/></FL>
      </div>
      <FL label="Discount Schedule (initial months offer)">
        <DiscountSchedEditor items={discounts} onChange={setDiscounts} baseRent={parseInt(f.rent, 10) || 0} meta={meta}/>
      </FL>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>Cancel</button>
        <button onClick={sub} disabled={loading} style={{ ...s.btn, background: T.gold, color: "#FFF", display: "flex", alignItems: "center", gap: 5 }}>
          <CheckCircle size={13}/>{loading ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

export function EditTenantModal({ tenant, tens = [], room, meta, onClose, onSave }) {
  const idTypes = meta?.idTypes || [];
  // Real broker rows from the backend (apps.brokers.models.Broker via MetaView) -
  // every broker on file, including ones with no tenancy yet, not just
  // whichever names happen to be on the tenants currently loaded here.
  const brokerSuggestions = meta?.brokers || [];

  const [f, setF] = useState({
    name: tenant.name,
    ph: tenant.ph,
    em: tenant.em,
    idT: tenant.idT,
    idN: tenant.idN,
    ci: tenant.ci,
    co: tenant.co,
    adv: String(tenant.adv),
    br: String(tenant.br),
    fm: tenant.fm != null ? String(tenant.fm) : "",
    broker: tenant.broker || ""
  });
  const [discounts, setDiscounts] = useState(tenant.discountSchedule || []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const phoneValid = validatePhone(f.ph);

  // Property / room context (read-only) - prefer the live room record,
  // fall back to what the tenant payload itself carries.
  const propName = tenant.propertyName || room?.propertyName || "—";
  const roomNo = room?.no ?? tenant.roomNo ?? "—";
  const roomType = (typeof room?.type === "object" ? room?.type?.name : room?.type) || tenant.roomType || "—";
  const roomFloor = room?.fl ?? tenant.roomFloor ?? "—";
  const listedRent = room?.rent ?? tenant.roomRent;
  const roomTerm = room?.term || tenant.roomTerm || "";
  // First-month override only applies to monthly rooms, and only for users the backend sends it to.
  const showFirstMonth = tenant.fmVisible && String(roomTerm || "monthly").toLowerCase() === "monthly";

  const sub = async () => {
    if (!phoneValid) {
      setError("Enter a valid phone number.");
      return;
    }
    if (f.co && f.ci && f.co < f.ci) {
      setError("Check-out date must not be before check-in.");
      return;
    }
    if (!isKnownBroker(f.broker, brokerSuggestions)) {
      setError(`Broker "${f.broker.trim()}" does not exist. Pick one from the list, or create it on the Brokers page first.`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onSave(tenant.id, {
        // The write endpoint requires `room` on every update (PUT). The
        // form doesn't edit it, so pass the tenant's existing room id.
        room: tenant.room,
        name: f.name,
        ph: f.ph,
        em: f.em,
        idT: f.idT,
        idN: f.idN,
        ci: f.ci,
        co: f.co,
        adv: parseFloat(f.adv) || 0,
        br: parseFloat(f.br) || 0,
        // Only sent when this user can see the field - otherwise omitted so it's never cleared by accident.
        ...(showFirstMonth ? { fm: f.fm !== "" && !isNaN(parseFloat(f.fm)) ? parseFloat(f.fm) : null } : {}),
        broker: f.broker,
        discountSchedule: discounts
      });
      onClose();
    } catch (err) {
      const fe = err?.response?.data?.errors;
      setError(err?.response?.data?.message || (fe?.first_month_rent && [].concat(fe.first_month_rent)[0]) || "Failed to update tenant.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 10, background: T.bg, borderRadius: 10, padding: 14, marginBottom: 16 }}>
        {[
          ["Property", propName],
          ["Room", roomNo],
          ["Type", roomType],
          ["Floor", roomFloor],
          ["Listed Rent", listedRent != null ? `${AED(listedRent)}${roomTerm ? ` / ${String(roomTerm).toLowerCase()}` : ""}` : "—"],
        ].map(([k, v]) => (
          <div key={k}>
            <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>{k}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: T.txt }}>{v}</div>
          </div>
        ))}
      </div>
      <FL label="Reassign to a different existing tenant?">
        <TenantTypeahead onPick={picked => setF(x => ({ ...x, ...picked }))} />
      </FL>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
        <FL label="Full Name" half><input style={s.inp} value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))}/></FL>
        <FL label="Phone" half>
          <input style={s.inp} type="tel" inputMode="tel" value={f.ph} onChange={e => setF(x => ({ ...x, ph: e.target.value }))}/>
          {f.ph && !phoneValid && <div style={{ color: T.r, fontSize: 11, marginTop: 4 }}>Enter a valid phone number.</div>}
        </FL>
        <FL label="Email" half><input style={s.inp} value={f.em} onChange={e => setF(x => ({ ...x, em: e.target.value }))}/></FL>
        <FL label="ID Type" half>
          <select style={{ ...s.sel, width: "100%" }} value={f.idT} onChange={e => setF(x => ({ ...x, idT: e.target.value }))}>
            {idTypes.map(t => <option key={t.id || t} value={t.id || t}>{t.label || t}</option>)}
          </select>
        </FL>
        <FL label="ID Number" half><input style={s.inp} value={f.idN} onChange={e => setF(x => ({ ...x, idN: e.target.value }))}/></FL>
        <FL label="Check-In" half><input style={s.inp} type="date" value={f.ci} onChange={e => setF(x => ({ ...x, ci: e.target.value }))}/></FL>
        <FL label="Check-Out (optional)" half>
          <input style={s.inp} type="date" value={f.co || ""} onChange={e => setF(x => ({ ...x, co: e.target.value }))}/>
          {tenant.st === "active" && !tenant.co && (
            <div style={{ color: T.muted, fontSize: 11, marginTop: 4 }}>
              Rent invoices will be generated once a check-out date is set.
            </div>
          )}
        </FL>
        <FL label={`Agreed Rent — Listed: ${room ? AED(room.rent) : ""}`} half>
          <input style={s.inp} type="number" value={f.br} onChange={e => setF(x => ({ ...x, br: e.target.value }))}/>
        </FL>
        {showFirstMonth && (
          <FL label="First Month Rent (AED)" half>
            <input style={s.inp} type="number" min="0" value={f.fm} placeholder="Auto" onChange={e => setF(x => ({ ...x, fm: e.target.value }))}/>
            <div style={{ color: T.muted, fontSize: 11, marginTop: 4 }}>
              Leave blank for the auto-calculated amount. Changes the first month's invoice only; it can't be changed once a payment is recorded against it.
            </div>
          </FL>
        )}
        <FL label="Advance (AED)" half><input style={s.inp} type="number" value={f.adv} onChange={e => setF(x => ({ ...x, adv: e.target.value }))}/></FL>
        <FL label="Broker">
          <BrokerTypeahead
            value={f.broker}
            onChange={v => setF(x => ({ ...x, broker: v }))}
            suggestions={brokerSuggestions}
            placeholder="Optional"
          />
        </FL>
      </div>
      <FL label="Discount Schedule">
        <DiscountSchedEditor items={discounts} onChange={setDiscounts} baseRent={parseFloat(f.br) || 0} meta={meta}/>
      </FL>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
        <button onClick={onClose} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>Cancel</button>
        <button onClick={sub} disabled={loading || !phoneValid} style={{ ...s.btn, background: phoneValid ? T.gold : "rgba(0,0,0,0.1)", color: phoneValid ? "#FFF" : T.muted, display: "flex", alignItems: "center", gap: 5 }}>
          <CheckCircle size={13}/>{loading ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

// ─── BROKER COMMISSION SETTINGS MODAL ──────────────────────────────────────
// Edits the singleton BrokerSettings row (brokers.models.BrokerSettings) -
// the three rates rate_for_tenant() resolves from: outside-broker (flat),
// and staff-broker long/short stay (>=90 days vs <90 days). Rates are
// stored server-side as fractions (0.10 = 10%); this form works in
// whole-percent for the admin and converts on load/submit.
export function BrokerSettingsModal({ onClose, onSaved }) {
  const [rates, setRates] = useState({ outsideBrokerRate: "", staffLongStayRate: "", staffShortStayRate: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    api.getBrokerSettings()
      .then(data => {
        if (!alive) return;
        setRates({
          outsideBrokerRate: String((data.outsideBrokerRate ?? 0) * 100),
          staffLongStayRate: String((data.staffLongStayRate ?? 0) * 100),
          staffShortStayRate: String((data.staffShortStayRate ?? 0) * 100),
        });
      })
      .catch(err => alive && setError(err?.response?.data?.message || "Failed to load commission rates."))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, []);

  const set = (key, v) => setRates(x => ({ ...x, [key]: v }));

  const parsed = Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, parseFloat(v)]));
  const valid = Object.values(parsed).every(v => !isNaN(v) && v >= 0 && v <= 100);

  const sub = async () => {
    if (!valid) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await api.updateBrokerSettings({
        outsideBrokerRate: parsed.outsideBrokerRate / 100,
        staffLongStayRate: parsed.staffLongStayRate / 100,
        staffShortStayRate: parsed.staffShortStayRate / 100,
      });
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to update commission rates.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ padding: 20, textAlign: "center", color: T.muted, fontSize: 13 }}>Loading…</div>;

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
        <FL label="Outside Broker Rate (%)" half>
          <input style={s.inp} type="number" step="0.01" min="0" max="100" value={rates.outsideBrokerRate}
            onChange={e => set("outsideBrokerRate", e.target.value)}/>
        </FL>
        <FL label="Staff Broker — Stay ≥ 3mo (%)" half>
          <input style={s.inp} type="number" step="0.01" min="0" max="100" value={rates.staffLongStayRate}
            onChange={e => set("staffLongStayRate", e.target.value)}/>
        </FL>
        <FL label="Staff Broker — Stay < 3mo (%)" half>
          <input style={s.inp} type="number" step="0.01" min="0" max="100" value={rates.staffShortStayRate}
            onChange={e => set("staffShortStayRate", e.target.value)}/>
        </FL>
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
        <button onClick={onClose} disabled={saving} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>
          Cancel
        </button>
        <button onClick={sub} disabled={saving || !valid} style={{ ...s.btn, background: valid ? T.gold : "rgba(0,0,0,0.1)", color: valid ? "#FFF" : T.muted, display: "flex", alignItems: "center", gap: 5 }}>
          <CheckCircle size={13}/>{saving ? "Saving…" : "Save Rates"}
        </button>
      </div>
    </div>
  );
}


// ─── SHIFT ROOM ────────────────────────────────────────────────────────────
// Moves an ACTIVE tenant to another room of the SAME property. Everything about
// the tenant is read-only here - the only inputs are the shifting date and the
// target room, which is picked from rooms that are vacant on that date (the
// backend decides which: same property, same rent term, not under
// maintenance, no overlapping tenancy). The new room's rent may differ from
// the current one: its listed rent is the agreed rent from the shifting date
// on (read-only, like a new booking), with the same optional discount schedule
// editor, and a "Rent after the shift" preview from the backend's billing
// engine. Saving frees the old room and occupies the new one - immediately for
// today, or automatically on the date for a future shift.
const localISO = d => {
  const x = d || new Date();
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

export function ShiftRoomModal({ tenant, rooms = [], meta, isSA = true, onClose, onShift, onCancelShift }) {
  const today = localISO();
  const checkIn = String(tenant.ci || "").slice(0, 10);
  const checkOut = String(tenant.co || "").slice(0, 10);
  const minDate = checkIn && checkIn > today ? checkIn : today;

  const [date, setDate] = useState(minDate);
  const [options, setOptions] = useState([]);
  const [loadingOpts, setLoadingOpts] = useState(false);
  const [toRoom, setToRoom] = useState("");
  // Discount schedule on the NEW room's rent (same editor as a new booking).
  const [discounts, setDiscounts] = useState([]);
  // "Rent after the shift" from the backend billing engine (null while loading / nothing chosen).
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const room = rooms.find(r => r.id === tenant.room);
  const roomNo = room?.no ?? tenant.roomNo ?? "—";
  const roomType = (typeof room?.type === "object" ? room?.type?.name : room?.type) || tenant.roomType || "—";
  const roomFloor = room?.fl ?? tenant.roomFloor ?? "—";
  const listedRent = room?.rent ?? tenant.roomRent;
  const roomTerm = String(room?.term || tenant.roomTerm || "").toLowerCase();
  const scheduled = tenant.scheduledShift;

  const dateValid = !!date && date >= minDate && (!checkOut || date <= checkOut);

  // Vacant-on-that-date rooms, refreshed whenever the shifting date changes.
  useEffect(() => {
    setToRoom("");
    if (scheduled || !dateValid) { setOptions([]); return; }
    let cancelled = false;
    setLoadingOpts(true);
    setError(null);
    api.getShiftOptions(tenant.id, date)
      .then(list => { if (!cancelled) setOptions(list); })
      .catch(err => { if (!cancelled) { setOptions([]); setError(err?.response?.data?.message || "Could not load vacant rooms."); } })
      .finally(() => { if (!cancelled) setLoadingOpts(false); });
    return () => { cancelled = true; };
  }, [tenant.id, date, dateValid, !!scheduled]);

  const chosen = options.find(o => String(o.id) === String(toRoom));
  const isFuture = date > today;
  const newRent = chosen ? Number(chosen.rent) : 0;

  // Discounts belong to one specific room's rent - start fresh when the room changes.
  useEffect(() => { setDiscounts([]); }, [toRoom]);

  // The editor keeps "rent charged" per month; what we SEND is the discount amount the user
  // typed (new rent - rent charged) and the backend applies it to the room's real rent.
  const apiDiscounts = discounts.map(d => ({
    ...d,
    discountAmount: d.discountedRent === "" || d.discountedRent == null ? "" : String(newRent - (parseFloat(d.discountedRent) || 0)),
  }));

  // Rent after the shift: re-asked whenever the room, date or discounts change.
  const discountKey = JSON.stringify(discounts);
  useEffect(() => {
    setPreview(null);
    setPreviewError(null);
    if (scheduled || !toRoom || !dateValid) return;
    let cancelled = false;
    setLoadingPreview(true);
    const t = setTimeout(() => {
      api.previewShift(tenant.id, { toRoom, shiftDate: date, discountSchedule: apiDiscounts })
        .then(p => { if (!cancelled) setPreview(p); })
        .catch(err => { if (!cancelled) setPreviewError(err?.response?.data?.message || "Could not load the rent details."); })
        .finally(() => { if (!cancelled) setLoadingPreview(false); });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant.id, toRoom, date, dateValid, discountKey, !!scheduled]);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onShift(tenant.id, { toRoom, shiftDate: date, discountSchedule: apiDiscounts });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to shift the room.");
    } finally {
      setSaving(false);
    }
  };

  const cancelScheduled = async () => {
    setSaving(true);
    setError(null);
    try {
      await onCancelShift(tenant.id);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to cancel the scheduled shift.");
    } finally {
      setSaving(false);
    }
  };

  const info = [
    ["Tenant", tenant.name],
    ["Phone", tenant.ph],
    ["Property", tenant.propertyName || "—"],
    ["Current Room", `${roomNo} · ${roomType}`],
    ["Floor", roomFloor],
    ["Listed Rent", listedRent != null ? `${AED(listedRent)}${roomTerm ? ` / ${roomTerm}` : ""}` : "—"],
    ...(isSA && (tenant.currentRent ?? tenant.br) != null ? [["Current Agreed Rent", AED(tenant.currentRent ?? tenant.br)]] : []),
    ["Check-In", fmt(tenant.ci)],
    ["Check-Out", fmt(tenant.co)],
  ];

  return (
    <div>
      {error && (
        <div style={{ background: `${T.r}18`, border: `1px solid ${T.r}44`, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
          {error}
        </div>
      )}

      {/* Read-only tenant data */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10, background: T.bg, borderRadius: 10, padding: 14, marginBottom: 16 }}>
        {info.map(([k, v]) => (
          <div key={k}>
            <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>{k}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: T.txt }}>{v}</div>
          </div>
        ))}
      </div>

      {scheduled ? (
        <div style={{ background: `${T.a}18`, border: `1px solid ${T.a}44`, borderRadius: 10, padding: 14, marginBottom: 6 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: T.txt, marginBottom: 4 }}>A room shift is already scheduled</div>
          <div style={{ fontSize: 12, color: T.muted }}>
            {tenant.name} moves from Room {scheduled.fromRoom} to Room {scheduled.toRoom} on {fmt(scheduled.date)}.
            Until then they stay in Room {scheduled.fromRoom}.
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
          <FL label="Shifting Date" half>
            <input
              style={s.inp}
              type="date"
              min={minDate}
              max={checkOut || undefined}
              value={date}
              onChange={e => setDate(e.target.value)}
            />
            {date && !dateValid && (
              <div style={{ color: T.r, fontSize: 11, marginTop: 4 }}>
                {checkOut && date > checkOut ? "Cannot be after the check-out date." : "Cannot be in the past or before check-in."}
              </div>
            )}
          </FL>
          <FL label="Shift To Room" half>
            <select
              style={{ ...s.sel, width: "100%" }}
              value={toRoom}
              onChange={e => setToRoom(e.target.value)}
              disabled={loadingOpts || !dateValid || options.length === 0}
            >
              <option value="">
                {loadingOpts ? "Loading rooms…" : options.length === 0 ? "No vacant rooms on this date" : "Select a vacant room"}
              </option>
              {options.map(o => (
                <option key={o.id} value={o.id}>
                  Room {o.number} · {o.room_type} · Floor {o.floor} · {AED(o.rent)}/{o.rent_term}
                </option>
              ))}
            </select>
            <div style={{ color: T.muted, fontSize: 11, marginTop: 4 }}>
              Only rooms in {tenant.propertyName || "this property"} that are vacant on the shifting date and billed {roomTerm || "the same way"} are listed. The new room's rent can be different.
            </div>
          </FL>
          {chosen && (
            <div style={{ flex: "0 0 100%" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0 4%" }}>
                <FL label="Agreed Rent from the Shifting Date (AED)" half>
                  {/* Read-only: like a new booking, the rent is the room's listed rent. */}
                  <input
                    style={{ ...s.inp, background: "rgba(0,0,0,0.04)", color: T.muted, cursor: "not-allowed" }}
                    type="number"
                    value={chosen.rent}
                    readOnly
                    disabled
                  />
                </FL>
              </div>
              {isSA && listedRent != null && newRent !== Number(listedRent) && (
                <div style={{ background: "#EC489918", border: "1px solid #EC489944", borderRadius: 8, padding: "8px 12px", fontSize: 12, color: "#EC4899", display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
                  <Tag size={13}/>Room {chosen.number} is {AED(Math.abs(newRent - Number(listedRent)))}/{chosen.rent_term} {newRent > Number(listedRent) ? "more" : "less"} than Room {roomNo}.
                </div>
              )}
              <FL label="Discount Schedule — specific months at different rates (optional)">
                <DiscountSchedEditor items={discounts} onChange={setDiscounts} baseRent={newRent} meta={meta} amountMode/>
              </FL>

              {/* Rent details after the shift */}
              <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 10 }}>
                <div style={{ fontSize: 10, color: T.muted, marginBottom: 8, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Rent After the Shift
                </div>
                {previewError && <div style={{ fontSize: 12, color: T.r }}>{previewError}</div>}
                {!previewError && loadingPreview && !preview && <div style={{ fontSize: 12, color: T.muted }}>Calculating…</div>}
                {preview && (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10, marginBottom: 10 }}>
                      {[
                        ...(preview.currentRent != null ? [["Rent Before", `${AED(preview.currentRent)}/${preview.term}`]] : []),
                        ["Rent After", `${AED(preview.newRent)}/${preview.term}`],
                        ...(preview.diff != null ? [["Difference", `${preview.diff > 0 ? "+" : preview.diff < 0 ? "−" : ""}${AED(Math.abs(preview.diff))}/${preview.term}`]] : []),
                        ["New Rent Applies From", preview.effectiveFrom ? fmt(preview.effectiveFrom) : "—"],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <div style={{ fontSize: 10, color: T.muted, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>{k}</div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: k === "Difference" ? (preview.diff > 0 ? T.r : T.g) : T.txt }}>{v}</div>
                        </div>
                      ))}
                    </div>
                    {preview.periods.length > 0 && (
                      <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                          <thead>
                            <tr style={{ color: T.muted, textAlign: "left" }}>
                              <th style={{ padding: "4px 6px", fontWeight: 600 }}>Invoice</th>
                              <th style={{ padding: "4px 6px", fontWeight: 600 }}>Due</th>
                              {preview.periods.some(p => p.oldAmt != null) && <th style={{ padding: "4px 6px", fontWeight: 600, textAlign: "right" }}>Before</th>}
                              <th style={{ padding: "4px 6px", fontWeight: 600, textAlign: "right" }}>After</th>
                            </tr>
                          </thead>
                          <tbody>
                            {preview.periods.map(p => (
                              <tr key={p.start} style={{ borderTop: `1px solid ${T.bdr}` }}>
                                <td style={{ padding: "5px 6px", color: T.txt }}>{p.label}</td>
                                <td style={{ padding: "5px 6px", color: T.muted }}>{fmt(p.due)}</td>
                                {preview.periods.some(x => x.oldAmt != null) && (
                                  <td style={{ padding: "5px 6px", textAlign: "right", color: T.muted }}>{p.oldAmt != null ? AED(p.oldAmt) : "—"}</td>
                                )}
                                <td style={{ padding: "5px 6px", textAlign: "right", fontWeight: 700, color: p.discounted ? "#EC4899" : T.txt }}>{AED(p.amt)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {preview.hasMore && <div style={{ fontSize: 11, color: T.muted, marginTop: 6 }}>Later invoices continue at the same rent (and discounts, if any).</div>}
                  </>
                )}
              </div>

              <div style={{ background: `${T.g}12`, border: `1px solid ${T.g}33`, borderRadius: 10, padding: "10px 14px", fontSize: 12, color: T.muted, marginBottom: 6 }}>
                {isFuture
                  ? <>On <b>{fmt(date)}</b>, {tenant.name} moves from Room <b>{roomNo}</b> to Room <b>{chosen.number}</b>. Until then Room {roomNo} stays occupied; on that day Room {roomNo} becomes vacant and Room {chosen.number} occupied.</>
                  : <>{tenant.name} moves from Room <b>{roomNo}</b> to Room <b>{chosen.number}</b> now. Room {roomNo} becomes vacant and Room {chosen.number} occupied.</>}
                {" "}The new rent applies to every invoice that starts on or after the shifting date; invoices already raised, and any payments received, are not changed.
              </div>
            </div>
          )}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
        <button onClick={onClose} disabled={saving} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>Close</button>
        {scheduled ? (
          <button onClick={cancelScheduled} disabled={saving} style={{ ...s.btn, background: `${T.r}18`, color: T.r, display: "flex", alignItems: "center", gap: 5 }}>
            <X size={13}/>{saving ? "Cancelling…" : "Cancel Scheduled Shift"}
          </button>
        ) : (
          <button
            onClick={submit}
            disabled={saving || !toRoom || !dateValid}
            style={{ ...s.btn, background: toRoom && dateValid ? T.gold : "rgba(0,0,0,0.1)", color: toRoom && dateValid ? "#FFF" : T.muted, display: "flex", alignItems: "center", gap: 5 }}
          >
            <ArrowRightLeft size={13}/>{saving ? "Shifting…" : isFuture ? "Schedule Shift" : "Shift Room"}
          </button>
        )}
      </div>
    </div>
  );
}