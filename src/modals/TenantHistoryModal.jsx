import { useEffect, useState } from 'react';
import { T, s } from '../utils/theme.js';
import { AED, pct, fmt, fmtMon, fmtStay } from '../utils/helpers.js';
import { Mo, Badge, MethodTag, Spinner, ErrorMsg, RD, BlacklistBadge } from '../components/UI.jsx';
import * as api from '../api/index.js';
import { can } from '../utils/permissions.js';

const RESTRICTED = '__restricted__';

const Box = ({ children }) => (
  <div style={{ background: T.bg, borderRadius: 10, padding: 14, marginBottom: 14 }}>{children}</div>
);

const Title = ({ children, color = T.muted }) => (
  <div style={{ fontSize: 10, color, marginBottom: 8, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
    {children}
  </div>
);

const Grid = ({ rows }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, background: T.bg, borderRadius: 10, padding: 14, marginBottom: 14 }}>
    {rows.map(([k, v, color]) => (
      <div key={k}>
        <div style={{ fontSize: 10, color: T.muted }}>{k}</div>
        {v === RESTRICTED ? (
          <RD/>
        ) : (
          <div style={{ fontSize: 13, fontWeight: 600, color: color || T.txt, wordBreak: 'break-word' }}>{v ?? '—'}</div>
        )}
      </div>
    ))}
  </div>
);

// Full record of one past (checked-out) stay. The list row is passed in only
// for the title - everything shown is fetched fresh from history-detail.
export default function TenantHistoryModal({ tenant, user, meta, onClose }) {
  const isSA = can(user, 'tenant_financials.view'); // may see money / ID details
  const [d, setD] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    api.getTenantHistoryDetail(tenant.id)
      .then(r => { if (alive) setD(r); })
      .catch(err => { if (alive) setError(err?.response?.data?.message || 'Unable to load this stay.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [tenant.id, attempt]);

  const body = (() => {
    if (loading) return <Spinner/>;
    if (error) return <ErrorMsg msg={error} onRetry={() => setAttempt(a => a + 1)}/>;
    if (!d) return null;

    const idLabel = (meta?.idTypes || []).find(x => x.id === d.idT)?.label || d.idT;
    const disc = d.rent_discount != null ? Number(d.rent_discount) : 0;
    const ds = d.discountSchedule || [];
    const out = d.outstanding || { balance: 0, count: 0 };
    const outstanding = Number(out.balance || 0);
    const bc = d.brokerCommission;
    const payments = d.payments || [];

    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <Badge v="checked_out"/>
          {d.profile?.is_blacklisted && <BlacklistBadge/>}
          <span style={{ fontSize: 12, color: T.muted }}>
            {fmt(d.ci)} → {d.co ? fmt(d.co) : `${fmt(d.left_on)} (no check-out date entered)`}
          </span>
        </div>

        {d.profile?.is_blacklisted && d.profile?.blacklisted_reason && (
          <div style={{ background: `${T.r}0F`, border: `1px solid ${T.r}33`, borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
            <Title color={T.r}>Blacklist Reason</Title>
            <div style={{ fontSize: 13, color: T.txt }}>{d.profile.blacklisted_reason}</div>
          </div>
        )}

        <Grid rows={[
          ['Tenant', d.name],
          ['Phone', d.ph],
          ['Email', d.em],
          ['ID', isSA ? `${idLabel}: ${d.idN || '—'}` : RESTRICTED],
          ['Broker', d.broker ? `${d.broker}${d.brokerIsStaff ? ' (Staff)' : ''}` : '—'],
        ]}/>

        <Grid rows={[
          ['Property', d.propertyName || '—'],
          ['Property Type', [d.propertyType, d.propertyGroup].filter(Boolean).join(' · ') || '—'],
          ['Room', `${d.roomNo ?? '—'} · ${d.roomType || '—'}`],
          ['Floor', d.roomFloor ?? '—'],
          ['Check-In', fmt(d.ci)],
          ['Check-Out', d.co ? fmt(d.co) : 'Not recorded'],
          ['Length of Stay', fmtStay(d.stay_days)],
          ['Listed Rent', d.roomRent != null ? `${AED(d.roomRent)}${d.roomTerm ? ` / ${String(d.roomTerm).toLowerCase()}` : ''}` : '—'],
        ]}/>

        <Grid rows={[
          ['Agreed Rent', isSA ? AED(d.br) : RESTRICTED],
          ['Advance', isSA ? AED(d.advRecv) : RESTRICTED],
          ...(isSA && disc > 0 ? [['Base Discount', AED(disc), '#EC4899']] : []),
          ...(isSA && d.financials ? [
            ['Total Billed', AED(d.financials.totalBilled)],
            ['Total Collected', AED(d.financials.totalCollected), T.g],
          ] : []),
          ['Outstanding Rent at Check-Out', outstanding > 0 ? `${AED(outstanding)} · ${out.count} unpaid rent invoice${out.count === 1 ? '' : 's'}` : 'Nil', outstanding > 0 ? T.r : T.g],
        ]}/>

        {(d.roomShifts || []).filter(sh => sh.status === 'completed').length > 0 && (
          <Box>
            <Title>Room Shift History</Title>
            {d.roomShifts.filter(sh => sh.status === 'completed').map(sh => (
              <div key={sh.id} style={{ padding: '6px 0', borderBottom: `1px solid ${T.bdr}`, fontSize: 12 }}>
                <div style={{ fontWeight: 600, color: T.txt }}>
                  Room {sh.fromRoom}{sh.fromFloor != null ? ` · Floor ${sh.fromFloor}` : ''} → Room {sh.toRoom}{sh.toFloor != null ? ` · Floor ${sh.toFloor}` : ''}
                </div>
                <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>
                  Shifted on {fmt(sh.date)}{sh.by ? ` · by ${sh.by}` : ''}
                  {isSA && sh.fromRent != null && sh.toRent != null ? ` · Listed rent ${AED(sh.fromRent)} → ${AED(sh.toRent)}` : ''}
                </div>
              </div>
            ))}
          </Box>
        )}

        {isSA && ds.length > 0 && (
          <Box>
            <Title color="#EC4899">Discount Schedule</Title>
            {ds.map((x, i) => (
              <div key={i} style={{ display: 'flex', gap: 12, padding: '5px 0', borderBottom: `1px solid ${T.bdr}`, fontSize: 12, flexWrap: 'wrap' }}>
                <span style={{ color: T.muted }}>
                  {x.fromMonth !== x.toMonth ? `${fmtMon(x.fromMonth)} – ${fmtMon(x.toMonth)}` : fmtMon(x.fromMonth)}
                </span>
                <span style={{ fontWeight: 700, color: T.gold }}>{AED(x.discountedRent)}/mo</span>
                <span style={{ color: '#EC4899' }}>Saving: {AED(d.br - parseFloat(x.discountedRent || 0))}/mo</span>
                {x.note && <span style={{ color: T.muted, fontStyle: 'italic' }}>{x.note}</span>}
              </div>
            ))}
          </Box>
        )}

        <Box>
          <Title>Documents</Title>
          {(d.docs || []).length === 0 ? (
            <span style={{ fontSize: 12, color: T.muted }}>No documents on file.</span>
          ) : (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {d.docs.map(x => (
                <span key={x} style={{ ...s.pill, background: `${T.g}22`, color: T.g }}>{x}</span>
              ))}
            </div>
          )}
        </Box>

        {isSA && bc && (
          <Box>
            <Title>Broker Commission · {d.broker}</Title>
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 12, marginBottom: bc.payments.length ? 10 : 0 }}>
              <div><div style={{ fontSize: 10, color: T.muted }}>Rate</div><b>{pct(bc.rate)}</b></div>
              <div><div style={{ fontSize: 10, color: T.muted }}>Commission</div><b>{AED(bc.commission)}</b></div>
              <div><div style={{ fontSize: 10, color: T.muted }}>Paid</div><b style={{ color: T.g }}>{AED(bc.paid)}</b></div>
              <div><div style={{ fontSize: 10, color: T.muted }}>Balance</div><b style={{ color: bc.balance > 0 ? T.r : T.g }}>{AED(bc.balance)}</b></div>
            </div>
            {bc.payments.map(bp => (
              <div key={bp.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: T.muted, padding: '2px 0' }}>
                <span>{fmt(bp.date)}</span>
                <MethodTag m={bp.method}/>
                <span style={{ color: T.g, fontWeight: 600 }}>{AED(bp.amt)}</span>
              </div>
            ))}
          </Box>
        )}

        {isSA && (
          <Box>
            <Title>Payment History</Title>
            {payments.length === 0 && <p style={{ fontSize: 12, color: T.muted, margin: 0 }}>No payment records.</p>}
            {payments.map(py => (
              <div key={py.id} style={{ padding: '8px 0', borderBottom: `1px solid ${T.bdr}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <div>
                    <div style={{ fontSize: 12 }}>
                      {py.period_label} <span style={{ color: T.muted, fontSize: 10 }}>· {py.type}</span>
                    </div>
                    <div style={{ fontSize: 10, color: T.muted }}>
                      Due {fmt(py.due_date)} · {AED(py.amt)}
                      {py.balance > 0 && py.collected > 0 ? ` · ${AED(py.balance)} left` : ''}
                    </div>
                  </div>
                  <Badge v={py.status}/>
                </div>
                {py.transactions.length > 0 && (
                  <div style={{ paddingLeft: 10, borderLeft: `2px solid ${T.bdr}` }}>
                    {py.transactions.map(tx => (
                      <div key={tx.id || tx.date} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: T.muted, padding: '2px 0' }}>
                        <span>{fmt(tx.date)}</span>
                        <MethodTag m={tx.method}/>
                        {tx.approval_status === 'pending'
                          ? <span style={{ color: T.muted, fontWeight: 600 }}>{AED(tx.amt)} · Pending approval</span>
                          : <span style={{ color: T.g, fontWeight: 600 }}>{AED(tx.amt)}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </Box>
        )}

        <div style={{ fontSize: 11, color: T.muted, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <span>Booking created {fmt(d.created_at)}</span>
          <span>Last updated {fmt(d.updated_at)}</span>
        </div>
      </div>
    );
  })();

  return (
    <Mo title={`${tenant.name} — Past Stay`} onClose={onClose} wide>
      {body}
    </Mo>
  );
}
