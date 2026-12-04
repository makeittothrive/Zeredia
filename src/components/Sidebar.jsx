import {
  Home, Building2, DoorOpen, Users, Users2, BookOpen, CreditCard,
  Receipt, BarChart3, Calendar, UserCheck, LogOut, History as HistoryIcon,
  Wallet, Landmark, Ban, ShieldCheck
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { T, s } from '../utils/theme.js';
import { userDisplayName } from '../utils/helpers.js';
import { can } from '../utils/permissions.js';
import Logo from './Logo.jsx';

// One list for everyone. A page shows up only if the user has its "view"
// permission (super admin has all of them). Staff and Permissions are
// super-admin-only pages and are appended below.
const NAV = [
  { id: "dashboard", path: "/dashboard", icon: Home, label: "Dashboard", perm: "dashboard.view" },
  { id: "properties", path: "/properties", icon: Building2, label: "Properties", perm: "properties.view" },
  { id: "rooms", path: "/rooms", icon: DoorOpen, label: "Rooms", perm: "rooms.view" },
  { id: "tenants", path: "/tenants", icon: Users, label: "Tenants", perm: "tenants.view" },
  { id: "bookings", path: "/bookings", icon: BookOpen, label: "Bookings", perm: "bookings.view" },
  { id: "vacating", path: "/vacating", icon: Calendar, label: "To Be Vacated", perm: "vacating.view" },
  { id: "history", path: "/history", icon: HistoryIcon, label: "History", perm: "history.view" },
  { id: "receivables", path: "/receivables", icon: CreditCard, label: "Receivables", perm: "receivables.view" },
  { id: "payment-history", path: "/payment-history", icon: Wallet, label: "Payment History", perm: "payment_history.view" },
  { id: "bad-debt", path: "/bad-debt", icon: Ban, label: "Bad Debt", perm: "bad_debt.view" },
  { id: "expenses", path: "/expenses", icon: Receipt, label: "Expenses", perm: "expenses.view" },
  { id: "reconciliation", path: "/reconciliation", icon: Landmark, label: "Reconciliation", perm: "reconciliation.view" },
  { id: "reports", path: "/reports", icon: BarChart3, label: "Reports", perm: "reports.view" },
  { id: "brokers", path: "/brokers", icon: Users2, label: "Brokers", perm: "brokers.view" }
];

const ADMIN_ONLY_NAV = [
  { id: "staff", path: "/staff", icon: UserCheck, label: "Staff" },
  { id: "permissions", path: "/permissions", icon: ShieldCheck, label: "Permissions" }
];

export default function Sidebar({ page, setPage, user, logout, pendingCount, open = false, onNavigate }) {
  const navigate = useNavigate();
  const location = useLocation();
  const isSA = user?.role === "super_admin";
  const nav = [
    ...NAV.filter(n => can(user, n.perm)),
    ...(isSA ? ADMIN_ONLY_NAV : [])
  ];

  const currentPath = location.pathname;

  const handleNav = (targetPath, id) => {
    navigate(targetPath);
    if (setPage) setPage(id);
    if (onNavigate) onNavigate();
  };

  return (
    <aside className="zr-sidebar" data-open={open ? "true" : "false"} style={s.sb}>
      <div style={{
        height: 60,
        padding: "0 16px",
        boxSizing: "border-box",
        borderBottom: `1px solid ${T.bdr}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0
      }}>
        <Logo w={160} variant="horizontal" theme="dark"/>
      </div>

      <nav style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
        {nav.map(({ id, path, icon: I, label }) => {
          const active = currentPath === path || page === id || (path === "/dashboard" && currentPath === "/");
          return (
            <button
              key={id}
              onClick={() => handleNav(path, id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                width: "100%",
                padding: "9px 16px",
                background: active ? `${T.gold}18` : "transparent",
                border: "none",
                borderLeft: active ? `3px solid ${T.gold}` : "3px solid transparent",
                color: active ? T.gold : T.muted,
                cursor: "pointer",
                fontSize: 13,
                fontWeight: active ? 700 : 400,
                textAlign: "left"
              }}
            >
              <I size={14}/>{label}
            </button>
          );
        })}

        {isSA && (
          <button
            onClick={() => handleNav("/approvals", "approvals")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              width: "100%",
              padding: "9px 16px",
              background: (currentPath === "/approvals" || page === "approvals") ? `${T.b}18` : "transparent",
              border: "none",
              borderLeft: (currentPath === "/approvals" || page === "approvals") ? `3px solid ${T.b}` : "3px solid transparent",
              color: (currentPath === "/approvals" || page === "approvals") ? T.b : T.muted,
              cursor: "pointer",
              fontSize: 13,
              fontWeight: (currentPath === "/approvals" || page === "approvals") ? 700 : 400,
              textAlign: "left"
            }}
          >
            <UserCheck size={14}/>Approvals
            {pendingCount > 0 && (
              <span style={{
                marginLeft: "auto",
                background: T.b,
                color: "#fff",
                borderRadius: 10,
                padding: "1px 6px",
                fontSize: 10,
                fontWeight: 700
              }}>
                {pendingCount}
              </span>
            )}
          </button>
        )}
      </nav>

      <div style={{ padding: "12px 16px", borderTop: `1px solid ${T.bdr}` }}>
        <div title={userDisplayName(user)} style={{ fontSize: 13, fontWeight: 600, color: T.txt, marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{userDisplayName(user)}</div>
        <div style={{ fontSize: 10, color: T.muted, marginBottom: 10 }}>
          {isSA ? "Super Administrator" : "Staff"}
        </div>
        <button
          onClick={logout}
          style={{
            ...s.btn,
            width: "100%",
            background: `${T.r}18`,
            color: T.r,
            padding: "7px",
            fontSize: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6
          }}
        >
          <LogOut size={12}/>Sign Out
        </button>
      </div>
    </aside>
  );
}
