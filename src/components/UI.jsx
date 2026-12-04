import { Component, useState } from 'react';
import { X, Pencil, Trash2, Wallet, Landmark, CreditCard, Inbox, CheckCircle, AlertCircle, RotateCcw, LogOut, AlertTriangle, Ban, XCircle } from 'lucide-react';
import { T, s, SC } from '../utils/theme.js';
import { AED } from '../utils/helpers.js';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  resetError = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return typeof this.props.fallback === 'function'
          ? this.props.fallback({ error: this.state.error, reset: this.resetError })
          : this.props.fallback;
      }
      return (
        <ErrorMsg
          msg={this.props.title || "An error occurred while displaying this section."}
          sub={this.state.error?.message || "Please try refreshing or adjusting your filters."}
          onRetry={this.resetError}
          retryLabel="Try Again"
        />
      );
    }
    return this.props.children;
  }
}

export const RD = () => (
  <span style={{ background: `${T.muted}33`, borderRadius: 4, padding: "2px 8px", fontSize: 12, color: T.muted }}>
    Restricted
  </span>
);

export const Badge = ({ v, label, color }) => {
  if (!v && !label) return null;
  const c = color || SC[v] || T.muted;
  const displayLabel = label || (v ? String(v).replace(/_/g, " ").replace(/\b\w/g, x => x.toUpperCase()) : "");
  return <span style={{ ...s.pill, background: `${c}22`, color: c }}>{displayLabel}</span>;
};

export const MethodTag = ({ m, label }) => {
  if (!m) return null;
  const key = String(m).toLowerCase();
  const isCash = key === "cash";
  const isBank = key === "bank" || key === "transfer";
  const col = isCash ? T.g : isBank ? T.b : T.partial;
  const displayLabel = label || (isCash ? "Cash" : isBank ? "Bank" : key.replace(/_/g, " ").replace(/\b\w/g, x => x.toUpperCase()));

  return (
    <span style={{ ...s.pill, background: `${col}22`, color: col, display: "inline-flex", alignItems: "center", gap: 4 }}>
      {isCash ? <Wallet size={10}/> : isBank ? <Landmark size={10}/> : <CreditCard size={10}/>}
      {displayLabel}
    </span>
  );
};

export const St = ({ icon: I, label, value, sub, col = "#1967FD" }) => (
  <div style={s.card}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
      <span style={{ fontSize: 11, color: T.muted, textTransform: "uppercase", letterSpacing: "0.07em" }}>{label}</span>
      <div style={{ background: `${col}22`, borderRadius: 8, padding: 6, display: "flex" }}>
        {I && <I size={15} color={col}/>}
      </div>
    </div>
    <div style={{ fontSize: 24, fontWeight: 700, color: T.txt }}>{value}</div>
    {sub && <div style={{ fontSize: 11, color: T.muted, marginTop: 4 }}>{sub}</div>}
  </div>
);

export const Mo = ({ title, children, onClose, wide }) => (
  <div style={s.modal} onClick={e => e.target === e.currentTarget && onClose()}>
    <div style={{ ...s.mbox, maxWidth: wide ? 720 : 540 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{title}</span>
        <button onClick={onClose} style={{ background: "none", border: "none", color: T.muted, cursor: "pointer" }}>
          <X size={18}/>
        </button>
      </div>
      {children}
    </div>
  </div>
);

export const FL = ({ label, children, half }) => (
  <div style={{ marginBottom: 12, flex: half ? "0 0 47%" : "0 0 100%" }}>
    <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 5, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
      {label}
    </label>
    {children}
  </div>
);

export const EditBtn = ({ onClick }) => (
  <button onClick={onClick} style={{ ...s.btn, background: "rgba(25,103,253,0.15)", color: T.gold, padding: "5px 10px", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}>
    <Pencil size={11}/>Edit
  </button>
);

export const DeleteBtn = ({ onClick, disabled, label = "Delete", iconOnly = false, title }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    title={title || label}
    style={{ ...s.btn, background: `${T.r}15`, color: T.r, padding: iconOnly ? "5px 8px" : "5px 10px", fontSize: 11, display: "flex", alignItems: "center", gap: 4, opacity: disabled ? 0.6 : 1 }}
  >
    <Trash2 size={11}/>{!iconOnly && label}
  </button>
);

export const Spinner = () => (
  <div style={{ display: "flex", justifyContent: "center", alignItems: "center", padding: 60 }}>
    <div style={{ width: 32, height: 32, border: `3px solid ${T.bdr}`, borderTopColor: T.gold, borderRadius: "50%", animation: "spin 0.8s linear infinite" }}/>
    <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
  </div>
);

export const ErrorMsg = ({
  msg = "Unable to load data.",
  sub,
  onRetry,
  retryLabel = "Retry",
  icon: I = AlertCircle,
  color = T.r
}) => (
  <div style={{ ...s.card, textAlign: "center", padding: 40 }}>
    <I size={40} color={color} style={{ margin: "0 auto 12px", display: "block" }}/>
    <div style={{ fontSize: 15, fontWeight: 600, color }}>
      {msg}
    </div>
    {sub && (
      <div style={{ fontSize: 13, color: T.muted, marginTop: 6 }}>
        {sub}
      </div>
    )}
    {onRetry && (
      <div style={{ marginTop: 14 }}>
        <button
          onClick={onRetry}
          style={{
            ...s.btn,
            background: `${T.gold}18`,
            color: T.gold,
            border: `1px solid ${T.gold}44`,
            padding: "6px 16px",
            fontSize: 12,
            display: "inline-flex",
            alignItems: "center",
            gap: 6
          }}
        >
          <RotateCcw size={12}/>{retryLabel}
        </button>
      </div>
    )}
  </div>
);

export const EmptyState = ({
  msg = "No data available.",
  icon: I = Inbox,
  sub,
  action,
  color = T.muted
}) => (
  <div style={{ ...s.card, textAlign: "center", padding: 40 }}>
    <I size={40} color={color} style={{ margin: "0 auto 12px", display: "block" }}/>
    <div style={{ fontSize: 15, fontWeight: 600, color: (color === T.g || color === T.r || color === T.a) ? color : T.txt }}>
      {msg}
    </div>
    {sub && (
      <div style={{ fontSize: 13, color: T.muted, marginTop: 6 }}>
        {sub}
      </div>
    )}
    {action && (
      <div style={{ marginTop: 14 }}>
        {action}
      </div>
    )}
  </div>
);


// Check-out dialog - replaces the browser's native alert/confirm so it
// matches the app's design. Two states:
//  - tenant has unpaid invoices  -> blocked: shows the amount + invoice
//    count, only a "Close" button (check-out is not possible)
//  - nothing owed                -> normal confirm: Cancel / Check Out
export const CheckoutDialog = ({ tenant, loading = false, onCancel, onConfirm }) => {
  if (!tenant) return null;
  const balance = Number(tenant.outstanding?.balance || 0);
  const count = Number(tenant.outstanding?.count || 0);
  const blocked = count > 0 && balance > 0;
  const col = blocked ? T.r : T.a;
  const Icon = blocked ? AlertTriangle : LogOut;

  return (
    <div style={s.modal} onClick={e => e.target === e.currentTarget && !loading && onCancel()}>
      <div style={{ ...s.mbox, maxWidth: 440, padding: 28 }}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start", marginBottom: 18 }}>
          <div style={{ background: `${col}18`, borderRadius: 12, padding: 10, display: "flex", flexShrink: 0 }}>
            <Icon size={20} color={col}/>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.txt, marginBottom: 4 }}>
              {blocked ? "Cannot check out" : "Check out tenant?"}
            </div>
            <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.5 }}>
              {blocked
                ? <><b style={{ color: T.txt }}>{tenant.name}</b> still has unpaid rent. Clear it in Receivables before checking out.</>
                : <>This will check out <b style={{ color: T.txt }}>{tenant.name}</b> and free up the room.</>}
            </div>
          </div>
          <button onClick={onCancel} disabled={loading} style={{ background: "none", border: "none", color: T.muted, cursor: "pointer", padding: 0 }}>
            <X size={18}/>
          </button>
        </div>

        {blocked && (
          <div style={{ background: `${T.r}0F`, border: `1px solid ${T.r}33`, borderRadius: 10, padding: "12px 14px", marginBottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontSize: 10, color: T.r, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Outstanding balance</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: T.r }}>{AED(balance)}</div>
            </div>
            <span style={{ ...s.pill, background: `${T.r}22`, color: T.r }}>
              {count} unpaid rent invoice{count === 1 ? "" : "s"}
            </span>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          {blocked ? (
            <button onClick={onCancel} style={{ ...s.btn, background: T.gold, color: "#FFF" }}>Close</button>
          ) : (
            <>
              <button onClick={onCancel} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>Cancel</button>
              <button onClick={onConfirm} disabled={loading} style={{ ...s.btn, background: T.r, color: "#FFF", display: "flex", alignItems: "center", gap: 5, opacity: loading ? 0.6 : 1 }}>
                <LogOut size={13}/>{loading ? "Checking out…" : "Check Out"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// Small pill shown next to a blacklisted tenant's name wherever their
// profile is displayed. `reason` (optional) shows as a tooltip.
export const BlacklistBadge = ({ reason }) => (
  <span
    title={reason || undefined}
    style={{ ...s.pill, background: `${T.r}22`, color: T.r, display: "inline-flex", alignItems: "center", gap: 4 }}
  >
    <Ban size={10}/>Blacklisted
  </span>
);

// Confirm dialog for blacklisting/un-blacklisting a tenant's profile
// (History page). mode: "blacklist" | "unblacklist". Blacklisting only
// blocks *future* bookings against that phone number - it does not touch
// this or any other existing tenancy.
export const BlacklistDialog = ({ tenant, mode = "blacklist", loading = false, error, onCancel, onConfirm }) => {
  const [reason, setReason] = useState("");
  if (!tenant) return null;
  const isBlacklist = mode === "blacklist";
  const col = T.r;

  return (
    <div style={s.modal} onClick={e => e.target === e.currentTarget && !loading && onCancel()}>
      <div style={{ ...s.mbox, maxWidth: 440, padding: 28 }}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start", marginBottom: 18 }}>
          <div style={{ background: `${col}18`, borderRadius: 12, padding: 10, display: "flex", flexShrink: 0 }}>
            <Ban size={20} color={col}/>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.txt, marginBottom: 4 }}>
              {isBlacklist ? "Blacklist tenant?" : "Remove from blacklist?"}
            </div>
            <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.5 }}>
              {isBlacklist
                ? <>This blocks <b style={{ color: T.txt }}>{tenant.name}</b> (by phone number) from having any new booking created. It does not affect any existing stay.</>
                : <><b style={{ color: T.txt }}>{tenant.name}</b> will be able to be booked again.</>}
            </div>
          </div>
          <button onClick={onCancel} disabled={loading} style={{ background: "none", border: "none", color: T.muted, cursor: "pointer", padding: 0 }}>
            <X size={18}/>
          </button>
        </div>

        {error && (
          <div style={{ background: `${T.r}0F`, border: `1px solid ${T.r}33`, borderRadius: 10, padding: "10px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
            {error}
          </div>
        )}

        {isBlacklist && (
          <div style={{ marginBottom: 18 }}>
            <label style={{ display: "block", fontSize: 11, color: T.muted, marginBottom: 5, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Reason (optional)
            </label>
            <textarea
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="e.g. Property damage, repeated non-payment…"
              rows={3}
              style={{ ...s.inp, width: "100%", resize: "vertical", fontFamily: "inherit" }}
            />
          </div>
        )}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={onCancel} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>Cancel</button>
          <button
            onClick={() => onConfirm(reason)}
            disabled={loading}
            style={{ ...s.btn, background: T.r, color: "#FFF", display: "flex", alignItems: "center", gap: 5, opacity: loading ? 0.6 : 1 }}
          >
            <Ban size={13}/>
            {loading ? (isBlacklist ? "Blacklisting…" : "Removing…") : (isBlacklist ? "Blacklist" : "Remove from Blacklist")}
          </button>
        </div>
      </div>
    </div>
  );
};

// Confirm dialog for cancelling a pending bank entry on the Reconciliation
// page. Same look as CheckoutDialog / BlacklistDialog (replaces window.confirm).
// `row` is a reconciliation row: { kind, name, detail, amount, direction }.
export const CancelBankEntryDialog = ({ row, loading = false, error, onCancel, onConfirm }) => {
  if (!row) return null;
  const col = T.r;
  const isPayment = row.kind === "payment";
  const isOut = row.direction === "out";

  return (
    <div style={s.modal} onClick={e => e.target === e.currentTarget && !loading && onCancel()}>
      <div style={{ ...s.mbox, maxWidth: 440, padding: 28 }}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start", marginBottom: 18 }}>
          <div style={{ background: `${col}18`, borderRadius: 12, padding: 10, display: "flex", flexShrink: 0 }}>
            <XCircle size={20} color={col}/>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.txt, marginBottom: 4 }}>
              {isPayment ? "Cancel this payment?" : "Cancel this entry?"}
            </div>
            <div style={{ fontSize: 13, color: T.muted, lineHeight: 1.5 }}>
              {isPayment
                ? <>This bank payment from <b style={{ color: T.txt }}>{row.name}</b> will be removed and the amount will go back to Receivables as still to be collected.</>
                : <>This bank {row.kind} entry (<b style={{ color: T.txt }}>{row.name}</b>) will be removed.</>}
            </div>
          </div>
          <button onClick={onCancel} disabled={loading} style={{ background: "none", border: "none", color: T.muted, cursor: "pointer", padding: 0 }}>
            <X size={18}/>
          </button>
        </div>

        <div style={{ background: `${col}0F`, border: `1px solid ${col}33`, borderRadius: 10, padding: "12px 14px", marginBottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10, color: col, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Amount</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: col }}>{isOut ? "−" : "+"}{AED(row.amount)}</div>
          </div>
          <span style={{ ...s.pill, background: `${col}22`, color: col, textAlign: "right" }}>{row.detail}</span>
        </div>

        {error && (
          <div style={{ background: `${T.r}0F`, border: `1px solid ${T.r}33`, borderRadius: 10, padding: "10px 12px", marginBottom: 14, fontSize: 12, color: T.r }}>
            {error}
          </div>
        )}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={onCancel} disabled={loading} style={{ ...s.btn, background: "rgba(0,0,0,0.06)", color: T.muted }}>Go Back</button>
          <button onClick={onConfirm} disabled={loading} style={{ ...s.btn, background: T.r, color: "#FFF", display: "flex", alignItems: "center", gap: 5, opacity: loading ? 0.6 : 1 }}>
            <XCircle size={13}/>{loading ? "Cancelling…" : (isPayment ? "Cancel Payment" : "Cancel Entry")}
          </button>
        </div>
      </div>
    </div>
  );
};