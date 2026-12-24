import { BellRing, Cake, Check, Gift, IndianRupee, MessageCircle, Phone, ScanLine, UserX } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { CopyButton, leadFormUrl } from '@/components/leads/lead-form-builder';
import { TakePaymentDrawer } from '@/components/payments/take-payment-drawer';
import { Ring } from '@/components/charts/ring';
import { AdaptiveGrid, type GridItem } from '@/components/layout/adaptive-grid';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Button, ButtonAnchor, ButtonLink } from '@/components/ui/button';
import { Card, CardFooter, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Pill, StatusPill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { rowLinkClass, Table } from '@/components/ui/table';
import { useFeature } from '@/features/use-feature';
import { useLogReminder, useMemberDetail, useMemberReferrals, type MemberDetail } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { REFERRAL_STATUS, rewardText } from '@/routes/referrals';
import { useGym, useGymId } from '@/app/config-context';
import { subdomainFor } from '@/app/resolve-gym';
import { useWide } from '@/hooks/use-media-query';
import { cap, hourLabel, termLabel, visitLabel } from '@/lib/labels';

import styles from './member-detail.module.css';

const REMINDER_LABEL = { due: 'Payment due', renewal: 'Renewal', birthday: 'Birthday wishes' } as const;

export function MemberDetailPage() {
  const { id = '' } = useParams();
  const q = useMemberDetail(id);

  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load this member" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (q.status === 'loading') return <DetailSkeleton />;
  if (!q.data)
    return (
      <Card>
        <EmptyState
          icon={UserX}
          title="Member not found"
          description="They may have been removed, or the link is wrong."
          action={<ButtonLink to="/members">Back to members</ButtonLink>}
        />
      </Card>
    );
  return <MemberView m={q.data} />;
}

function MemberView({ m }: { m: MemberDetail }) {
  const fmt = useFormat();
  const reminders = useFeature('owner_reminders');
  const [reminded, setReminded] = useState(false);
  const log = useLogReminder();
  const [paying, setPaying] = useState(false);
  const wide = useWide();
  const digits = m.phone.replace(/\D/g, '');

  const payments: GridItem = { key: 'payments', feature: 'owner_fees', span: wide ? 'wide' : 'full', render: () => <PaymentsCard m={m} /> };
  const reminderCard: GridItem = { key: 'reminders', feature: 'owner_reminders', span: 'half', render: () => <RemindersCard m={m} /> };
  // Wide: payments sits beside reminders. Narrower: reminders pairs with profile and the table gets a full row.
  const items: GridItem[] = [
    { key: 'membership', span: 'half', render: () => <MembershipCard m={m} /> },
    { key: 'attendance', feature: 'owner_attendance', span: 'half', render: () => <AttendanceCard m={m} /> },
    { key: 'profile', span: 'half', render: () => <ProfileCard m={m} /> },
    ...(wide ? [payments, reminderCard] : [reminderCard, payments]),
    { key: 'referrals', feature: 'owner_referrals', span: 'full', render: () => <ReferralCard m={m} /> },
  ];

  return (
    <PageStack className="fadeIn">
      <PageHeader back={{ to: '/members', label: 'Members' }} />
      <Card>
        <div className={styles.identity}>
          <div className={styles.who}>
            <Avatar name={m.name} size="xl" />
            <div className={styles.whoText}>
              <div className={styles.nameRow}>
                <h2 className="title1">{m.name}</h2>
                <StatusPill status={m.status} />
              </div>
              <p className="bodySm muted">
                {m.planName} member · joined {fmt.date(m.joinedOn)} · {m.phone}
              </p>
            </div>
          </div>
          <div className={styles.actions}>
            <Button variant="primary" icon={IndianRupee} onClick={() => setPaying(true)}>
              Take payment
            </Button>
            {reminders.enabled ? (
              <Button
                icon={reminded ? Check : BellRing}
                disabled={reminded}
                onClick={() => {
                  setReminded(true);
                  log.mutate({ memberId: m.id, kind: m.amountDue > 0 ? 'due' : 'renewal' });
                }}
                aria-label={reminded ? `Reminder sent to ${m.firstName}` : `Send ${m.firstName} a reminder`}>
                {reminded ? 'Reminder sent' : 'Remind'}
              </Button>
            ) : null}
            <ButtonAnchor href={`https://wa.me/${digits}`} icon={MessageCircle} aria-label={`WhatsApp ${m.firstName} (opens in a new tab)`}>
              WhatsApp
            </ButtonAnchor>
            <ButtonAnchor href={`tel:+${digits}`} icon={Phone} aria-label={`Call ${m.firstName}`}>
              Call
            </ButtonAnchor>
          </div>
        </div>
        <TakePaymentDrawer open={paying} onClose={() => setPaying(false)} memberId={m.id} />
        <p className="srOnly" aria-live="polite">
          {reminded ? `Reminder queued for ${m.name}.` : ''}
        </p>
      </Card>
      <AdaptiveGrid items={items} />
    </PageStack>
  );
}

function MembershipCard({ m }: { m: MemberDetail }) {
  const fmt = useFormat();
  const left = Math.max(0, m.daysLeft);
  const share = m.termDays > 0 ? left / m.termDays : 0;
  return (
    <Card aria-labelledby="ms-title">
      <CardHeader id="ms-title" title="Membership" subtitle={`${m.planName} · ${termLabel(m.daysLeft)}`} />
      <div className={styles.ringRow}>
        <Ring value={share} size={112} label={`${left} of ${m.termDays} days left in this term`}>
          <span className={styles.ringValue}>{left}</span>
          <span className="labelSm muted">days left</span>
        </Ring>
        <dl className={styles.facts}>
          <div>
            <dt>Started</dt>
            <dd>{fmt.date(m.startOn)}</dd>
          </div>
          <div>
            <dt>{m.daysLeft < 0 ? 'Ended' : 'Ends'}</dt>
            <dd>{fmt.date(m.endOn)}</dd>
          </div>
          <div>
            <dt>Price</dt>
            <dd>{fmt.money(m.price)}</dd>
          </div>
          <div>
            <dt>Paid this term</dt>
            <dd>{fmt.money(m.paidAmount)}</dd>
          </div>
        </dl>
      </div>
      <CardFooter>
        {m.amountDue > 0 ? (
          <span className={`label ${styles.due}`}>
            {fmt.money(m.amountDue)} due
            {m.carried > 0 ? ` · ${fmt.money(m.carried)} from earlier terms` : m.status === 'overdue' ? ' · term expired' : ' · part paid'}
          </span>
        ) : (
          <Pill tone="success" icon={Check}>
            Paid up
          </Pill>
        )}
      </CardFooter>
    </Card>
  );
}

function AttendanceCard({ m }: { m: MemberDetail }) {
  return (
    <Card aria-labelledby="ma-title">
      <CardHeader id="ma-title" title="Attendance" subtitle="Last 30 days" />
      <dl className={styles.facts}>
        <div>
          <dt>Visits</dt>
          <dd className={styles.big}>{m.visits30}</dd>
        </div>
        <div>
          <dt>Per week</dt>
          <dd className={styles.big}>{m.avgPerWeek}</dd>
        </div>
        <div>
          <dt>Last visit</dt>
          <dd>{visitLabel(m.daysSinceVisit)}</dd>
        </div>
        <div>
          <dt>Usually comes at</dt>
          <dd>{hourLabel(m.usualHour)}</dd>
        </div>
      </dl>
      <CardFooter>
        <span className="bodySm muted">90-day calendar and hour pattern</span>
        <ButtonLink to={`/attendance/${m.id}`} size="sm" variant="ghost" icon={ScanLine}>
          Full attendance
        </ButtonLink>
      </CardFooter>
    </Card>
  );
}

function ProfileCard({ m }: { m: MemberDetail }) {
  const fmt = useFormat();
  const birthdays = useFeature('owner_birthdays');
  return (
    <Card aria-labelledby="mp-title">
      <CardHeader id="mp-title" title="Profile" />
      <dl className={styles.facts}>
        <div>
          <dt>Phone</dt>
          <dd>{m.phone}</dd>
        </div>
        <div>
          <dt>Member ID</dt>
          <dd>{m.code}</dd>
        </div>
        <div>
          <dt>Birthday</dt>
          <dd>{fmt.date(m.birthday, 'short')}</dd>
        </div>
        <div>
          <dt>Age</dt>
          <dd>{m.age}</dd>
        </div>
      </dl>
      {birthdays.enabled && m.daysToBirthday <= 30 ? (
        <CardFooter>
          <Pill tone="brand" icon={Cake}>
            {m.daysToBirthday === 0 ? 'Birthday today' : `Birthday ${m.daysToBirthday === 1 ? 'tomorrow' : `in ${m.daysToBirthday} days`}`}
          </Pill>
          <Link to="/birthdays" className="label" style={{ color: 'var(--color-brand-text)' }}>
            Birthdays
          </Link>
        </CardFooter>
      ) : null}
    </Card>
  );
}

function PaymentsCard({ m }: { m: MemberDetail }) {
  const fmt = useFormat();
  const total = m.payments.reduce((s, p) => s + p.amount, 0);
  return (
    <Card aria-labelledby="mpay-title">
      <CardHeader id="mpay-title" title="Payments" subtitle={`${m.payments.length} in the last 13 months · ${fmt.money(total)} total`} />
      {m.payments.length === 0 ? (
        <EmptyState compact icon={IndianRupee} title="No payments yet" />
      ) : (
        <Table
          caption={`Payments from ${m.name}`}
          compact
          stickyHeader={false}
          rows={m.payments}
          rowKey={(p) => p.id}
          columns={[
            {
              key: 'date',
              header: 'Date',
              cell: (p) => (
                <span style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ whiteSpace: 'nowrap' }}>{fmt.date(p.paidOn)}</span>
                  {p.receiptId ? (
                    <Link to={`/receipts/${p.receiptId}`} className={rowLinkClass} style={{ fontSize: 'var(--type-label-sm)' }}>
                      {p.receiptNumber}
                    </Link>
                  ) : null}
                </span>
              ),
            },
            { key: 'plan', header: 'Plan', cell: (p) => p.planName },
            { key: 'method', header: 'Method', cell: (p) => <Pill>{p.method}</Pill> },
            { key: 'amount', header: 'Amount', align: 'right', cell: (p) => <span style={{ whiteSpace: 'nowrap' }}>{fmt.money(p.amount)}</span> },
          ]}
        />
      )}
    </Card>
  );
}

function RemindersCard({ m }: { m: MemberDetail }) {
  const fmt = useFormat();
  return (
    <Card aria-labelledby="mrem-title">
      <CardHeader id="mrem-title" title="Reminders sent" subtitle="Last 14 days" />
      {m.reminders.length === 0 ? (
        <EmptyState compact icon={BellRing} title="No reminders sent" description="Nothing has gone out to this member recently." />
      ) : (
        <ul className={styles.list}>
          {m.reminders.map((r) => (
            <li key={r.id} className={styles.item}>
              <span className="label">{REMINDER_LABEL[r.kind]}</span>
              <span className="labelSm muted" style={{ fontWeight: 500 }}>
                {r.channel} · {cap(fmt.date(r.sentOn, 'short'))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function DetailSkeleton() {
  return (
    <PageStack>
      <span className="srOnly" role="status">
        Loading member…
      </span>
      <Skeleton width={90} height={14} />
      <Card>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <Skeleton width={56} height={56} radius="50%" />
          <div style={{ flex: 1, display: 'grid', gap: 8 }}>
            <Skeleton width="30%" height={20} />
            <Skeleton width="45%" />
          </div>
          <Skeleton width={150} height={40} />
        </div>
      </Card>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--gutter)' }}>
        <Skeleton height={240} radius="var(--radius-lg)" />
        <Skeleton height={240} radius="var(--radius-lg)" />
      </div>
    </PageStack>
  );
}

function ReferralCard({ m }: { m: MemberDetail }) {
  const fmt = useFormat();
  const gym = useGym();
  const gymId = useGymId();
  const inquiries = useFeature('owner_inquiries');
  const q = useMemberReferrals(m.id);
  const info = q.data;
  const link = info ? leadFormUrl(subdomainFor(gymId), undefined, info.code) : '';
  const invite = `Hi ${m.firstName}! Know someone who’d like to train at ${gym.name}? Send them this link: ${link}`;
  return (
    <Card aria-labelledby="mref-title">
      <CardHeader
        id="mref-title"
        title="Referrals"
        subtitle={info?.referredBy ? `Joined through ${info.referredBy.name}` : 'Friends this member has brought in'}
        actions={
          info?.referredBy ? (
            <Link to={`/members/${info.referredBy.memberId}`} className="label" style={{ color: 'var(--color-brand-text)' }}>
              Referred by {info.referredBy.name}
            </Link>
          ) : undefined
        }
      />
      {!info ? (
        <Skeleton height={60} />
      ) : (
        <>
          {inquiries.enabled ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span className="bodySm">
                Personal link · code <strong className="tabular">{info.code}</strong>
              </span>
              <span style={{ flex: 1 }} />
              <CopyButton size="sm" text={link} />
              <ButtonAnchor size="sm" href={`https://wa.me/${m.phone.replace(/\D/g, '')}?text=${encodeURIComponent(invite)}`} icon={MessageCircle}>
                Send link on WhatsApp
              </ButtonAnchor>
            </div>
          ) : null}
          {info.credits.length ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {info.credits.map((c) => (
                <Pill key={c.id} tone="success" icon={Gift}>
                  {c.kind === 'days' ? `${c.value} free days` : c.kind === 'amount' ? `${fmt.money(c.value)} off` : `${c.value}% off`} for next renewal
                </Pill>
              ))}
            </div>
          ) : null}
          {info.referrals.length === 0 ? (
            <p className="bodySm muted">No referrals yet.</p>
          ) : (
            <ul className={styles.list}>
              {info.referrals.map((r) => (
                <li key={r.id} className={styles.item}>
                  <span>
                    {r.memberId ? (
                      <Link to={`/members/${r.memberId}`} className={rowLinkClass}>
                        {r.referredName}
                      </Link>
                    ) : (
                      r.referredName
                    )}
                    <span className="labelSm muted" style={{ fontWeight: 500 }}>
                      {' '}
                      · {fmt.date(r.createdOn, 'short')}
                    </span>
                  </span>
                  <Pill tone={REFERRAL_STATUS[r.status].tone} dot>
                    {r.status === 'rewarded' ? rewardText(r, fmt) : REFERRAL_STATUS[r.status].label}
                  </Pill>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
