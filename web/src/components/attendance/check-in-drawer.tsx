import { Check, CircleAlert, ScanLine } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { SearchField } from '@/components/ui/inputs';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Pill, StatusPill } from '@/components/ui/pill';
import { Avatar } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { CHECKIN_COOLDOWN_HOURS, useCheckIn, useCheckInData, type CheckInCandidate, type CheckInResult } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { hourLabel } from '@/lib/labels';

import styles from './check-in.module.css';

/** Front-desk check-in: find a member by name or phone and record the visit. */
export function CheckInDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Drawer open={open} onClose={onClose} title="Check in a member">
      {open ? <CheckInBody /> : null}
    </Drawer>
  );
}

type Notice = { tone: 'ok' | 'caution'; text: string };

function CheckInBody() {
  const q = useCheckInData();
  const checkIn = useCheckIn();
  const fmt = useFormat();
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  if (q.status === 'error') return <ErrorState title="Couldn’t load members" error={q.error} onRetry={q.retry} compact />;
  if (!q.data)
    return (
      <div style={{ display: 'grid', gap: 12 }} aria-busy="true">
        <span className="srOnly" role="status">
          Loading members…
        </span>
        <Skeleton height={40} />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={44} />
        ))}
      </div>
    );

  const { members, recent, total } = q.data;
  const needle = query.trim().toLowerCase();
  const digits = needle.replace(/\D/g, '');
  const matches = needle
    ? members.filter((m) => m.name.toLowerCase().includes(needle) || (digits.length >= 3 && m.phone.replace(/\D/g, '').includes(digits))).slice(0, 8)
    : [];

  const go = (m: CheckInCandidate) => {
    setPendingId(m.id);
    setNotice(null);
    checkIn.mutate(m.id, {
      onSuccess: (r: CheckInResult) => {
        setPendingId(null);
        if (!r.ok) {
          setNotice({ tone: 'caution', text: `${m.name} already checked in at ${hourLabel(r.hour)}. Repeat check-ins within ${CHECKIN_COOLDOWN_HOURS} hours are ignored.` });
          return;
        }
        const issues: string[] = [];
        if (m.daysLeft < 0) issues.push(`their term ended ${-m.daysLeft} day${m.daysLeft === -1 ? '' : 's'} ago`);
        if (m.amountDue > 0) issues.push(`${fmt.money(m.amountDue)} is due`);
        setNotice({
          tone: issues.length ? 'caution' : 'ok',
          text: `${m.name} checked in at ${hourLabel(r.hour)}.${issues.length ? ` Heads up: ${issues.join(' and ')}.` : ''}`,
        });
        setQuery('');
      },
      onError: () => {
        setPendingId(null);
        setNotice({ tone: 'caution', text: 'Couldn’t record that check-in. Please try again.' });
      },
    });
  };

  return (
    <>
      <SearchField label="Find member by name or phone" placeholder="Name or phone number" value={query} onChange={setQuery} />
      <div aria-live="polite">
        {notice ? (
          <p className={`${styles.notice} ${notice.tone === 'ok' ? styles.ok : styles.caution}`}>
            {notice.tone === 'ok' ? <Check size={16} aria-hidden style={{ marginTop: 2 }} /> : <CircleAlert size={16} aria-hidden style={{ marginTop: 2 }} />}
            <span>{notice.text}</span>
          </p>
        ) : null}
      </div>

      {needle ? (
        matches.length === 0 ? (
          <EmptyState compact icon={ScanLine} title="No member found" description="Try the last digits of their phone number. Lapsed members need to renew first." />
        ) : (
          <ul className={styles.list} aria-label="Matching members">
            {matches.map((m) => (
              <li key={m.id} className={styles.row}>
                <Avatar name={m.name} />
                <span className={styles.text}>
                  <span className={styles.name}>{m.name}</span>
                  <span className={styles.sub}>
                    {m.phone}
                    {m.amountDue > 0 ? <span className={styles.warn}> · {fmt.money(m.amountDue)} due</span> : null}
                  </span>
                </span>
                {m.status !== 'active' ? <StatusPill status={m.status} /> : null}
                {m.checkedInHour !== null ? <Pill tone="success" icon={Check}>In at {hourLabel(m.checkedInHour)}</Pill> : null}
                <Button size="sm" variant="primary" aria-label={`Check in ${m.name}`} disabled={pendingId === m.id} onClick={() => go(m)}>
                  {pendingId === m.id ? 'Checking in…' : 'Check in'}
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <section aria-labelledby="ci-recent">
          <p className={styles.count}>
            <span className="eyebrow" id="ci-recent">
              Checked in today
            </span>
            <span className="label tabular">{fmt.number(total)}</span>
          </p>
          {recent.length === 0 ? (
            <p className="bodySm muted" style={{ marginTop: 8 }}>
              Nobody yet today.
            </p>
          ) : (
            <ul className={styles.list} aria-label="Most recent check-ins">
              {recent.map((r, i) => (
                <li key={`${r.memberId}-${i}`} className={styles.row}>
                  <Avatar name={r.name} size="sm" />
                  <span className={styles.text}>
                    <span className={styles.name}>{r.name}</span>
                  </span>
                  <span className={styles.sub}>
                    {hourLabel(r.hour)}
                    {r.source === 'desk' ? ' · front desk' : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
