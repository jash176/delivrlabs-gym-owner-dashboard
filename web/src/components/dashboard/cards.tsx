import { ArrowRight, BellRing, Cake, CalendarDays, CalendarPlus, Check, ChevronRight, Clock, MapPin, PartyPopper, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { parseISODate, plural, relativeDays } from '@shared/lib/format';

import { BarChart } from '@/components/charts/bar-chart';
import { Heatmap } from '@/components/charts/heatmap';
import { Meter } from '@/components/charts/ring';
import { summarizeSeries } from '@/components/charts/summarize';
import { Avatar } from '@/components/ui/avatar';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardFooter, CardHeader } from '@/components/ui/card';
import { CountUp } from '@/components/ui/count-up';
import { EmptyState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { useFeature } from '@/features/use-feature';
import { useLogReminder, type AdminDashboard } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { useWide } from '@/hooks/use-media-query';

import styles from './dashboard.module.css';

function FootLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className={styles.footLink}>
      {children} <ArrowRight size={14} aria-hidden />
    </Link>
  );
}

export function RevenueCard({ d }: { d: AdminDashboard }) {
  const fmt = useFormat();
  const label = summarizeSeries('Collections', 'last 6 months', d.collectionTrend, fmt.money);
  return (
    <Card aria-labelledby="rev-title">
      <CardHeader id="rev-title" title="Revenue" subtitle="Run-rate from active memberships · cash collected by month" />
      <div className={styles.figures}>
        <div className={styles.figure}>
          <span className="label muted">MRR</span>
          <span className="display3">
            <CountUp value={d.mrr} format={fmt.money} />
          </span>
        </div>
        <div className={styles.figure}>
          <span className="label muted">ARR</span>
          <span className="display3">
            <CountUp value={d.arr} format={fmt.moneyShort} />
          </span>
        </div>
      </div>
      <BarChart data={d.collectionTrend} label={label} formatValue={fmt.moneyShort} height={190} />
      <CardFooter>
        <span className="bodySm muted">Bars show cash collected per calendar month</span>
        <FootLink to="/fees">Open fees</FootLink>
      </CardFooter>
    </Card>
  );
}

export function AttendanceCard({ d }: { d: AdminDashboard }) {
  const fmt = useFormat();
  const wide = useWide();
  const total = d.weekCheckIns.reduce((s, p) => s + p.value, 0);
  const label = summarizeSeries('Check-ins', 'last 7 days', d.weekCheckIns, fmt.number);
  const bars = <BarChart data={d.weekCheckIns} label={label} formatValue={fmt.number} height={190} />;

  return (
    <Card aria-labelledby="att-title">
      <CardHeader id="att-title" title="Attendance this week" subtitle={`${fmt.number(total)} check-ins over the last 7 days`} />
      {wide ? (
        <div className={styles.split}>
          <div>{bars}</div>
          <div>
            <p className={`label muted ${styles.subhead}`}>By hour of day</p>
            <Heatmap hours={d.heatmap.hours} days={d.heatmap.days} />
          </div>
        </div>
      ) : (
        bars
      )}
      <CardFooter>
        <span className="bodySm muted">Typical {DAY_NAME(d.today)}: {d.typicalCheckIns} by this hour</span>
        <FootLink to="/attendance">Open attendance</FootLink>
      </CardFooter>
    </Card>
  );
}

const DAY_NAME = (iso: string) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][parseISODate(iso).getDay()];

export function RenewalsCard({ d }: { d: AdminDashboard }) {
  const fmt = useFormat();
  const reminders = useFeature('owner_reminders');
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  const log = useLogReminder();
  const [announce, setAnnounce] = useState('');

  return (
    <Card aria-labelledby="ren-title">
      <CardHeader
        id="ren-title"
        title="Upcoming renewals"
        subtitle={`${plural(d.attention.renewalsThisWeek.count, 'membership')} ending in the next 7 days`}
      />
      {d.renewalsTop.length === 0 ? (
        <EmptyState compact icon={Check} title="No renewals this week" description="Nobody’s membership ends in the next 7 days." />
      ) : (
        <ul className={styles.list}>
          {d.renewalsTop.map((m) => {
            const done = sent.has(m.id);
            return (
              <li key={m.id} className={styles.row}>
                <Avatar name={m.name} />
                <span className={styles.rowText}>
                  <Link to={`/members/${m.id}`} className={styles.rowName}>
                    {m.name}
                  </Link>
                  <span className={styles.rowMeta}>
                    {m.planName} · ends {relativeDays(m.daysLeft)}
                    {m.amountDue > 0 ? ` · ${fmt.money(m.amountDue)} due` : ''}
                  </span>
                </span>
                {reminders.enabled ? (
                  <Button
                    size="sm"
                    variant={done ? 'ghost' : 'secondary'}
                    icon={done ? Check : BellRing}
                    disabled={done}
                    aria-label={done ? `Reminder sent to ${m.firstName}` : `Remind ${m.firstName}`}
                    onClick={() => {
                      setSent((s) => new Set(s).add(m.id));
                      log.mutate({ memberId: m.id, kind: 'renewal' });
                      setAnnounce(`Renewal reminder queued for ${m.name}.`);
                    }}>
                    {done ? 'Sent' : 'Remind'}
                  </Button>
                ) : (
                  <Pill tone={m.daysLeft <= 2 ? 'warning' : 'neutral'} icon={Clock}>
                    {m.daysLeft === 0 ? 'Today' : `${m.daysLeft}d`}
                  </Pill>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="srOnly" aria-live="polite">
        {announce}
      </p>
      <CardFooter>
        <span className="bodySm muted">Sorted by end date</span>
        <FootLink to="/renewals">All renewals</FootLink>
      </CardFooter>
    </Card>
  );
}

export function InquiriesCard({ d }: { d: AdminDashboard }) {
  const p = d.pipeline;
  const total = Math.max(1, p.new + p.followUp + p.converted);
  const stages = [
    { key: 'new', label: 'New', value: p.new, color: 'var(--status-info-fg)' },
    { key: 'follow', label: 'Follow-up', value: p.followUp, color: 'var(--status-warning-fg)' },
    { key: 'conv', label: 'Converted', value: p.converted, color: 'var(--status-success-fg)' },
  ];
  return (
    <Card aria-labelledby="inq-title">
      <CardHeader
        id="inq-title"
        title="Inquiry pipeline"
        subtitle={`${d.inquiries.open} open · ${d.inquiries.convertedThisMonth} converted this month`}
      />
      <div className={styles.pipeline}>
        {stages.map((s, i) => (
          <div key={s.key} style={{ display: 'contents' }}>
            {i > 0 ? <ChevronRight size={16} className={styles.stageArrow} aria-hidden /> : null}
            <div className={[styles.stage, s.key === 'conv' && styles.stageConverted].filter(Boolean).join(' ')}>
              <span className={styles.stageLabel}>{s.label}</span>
              <span className="display3">
                <CountUp value={s.value} format={String} />
              </span>
            </div>
          </div>
        ))}
      </div>
      <dl className={styles.pipeStats}>
        <div>
          <dt className="labelSm muted">Conversion</dt>
          <dd className="label tabular">{Math.round((p.converted / Math.max(1, p.new + p.followUp + p.converted + p.lost)) * 100)}%</dd>
        </div>
        <div>
          <dt className="labelSm muted">Lost</dt>
          <dd className="label tabular">{p.lost}</dd>
        </div>
        <div>
          <dt className="labelSm muted">Converted this month</dt>
          <dd className="label tabular">{d.inquiries.convertedThisMonth}</dd>
        </div>
      </dl>
      <div className={styles.funnel} aria-hidden>
        {stages.map((s) => (
          <span key={s.key} className={styles.funnelSeg} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} />
        ))}
      </div>
      <CardFooter>
        {d.attention.followUpsDue.count > 0 ? (
          <Pill tone="info" icon={Clock}>
            {plural(d.attention.followUpsDue.count, 'follow-up')} due
          </Pill>
        ) : (
          <span className="bodySm muted">No follow-ups due</span>
        )}
        <FootLink to="/inquiries">Open inquiries</FootLink>
      </CardFooter>
    </Card>
  );
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const KIND_LABEL = { class: 'Class', workshop: 'Workshop', challenge: 'Challenge', social: 'Social' } as const;

export function NextEventCard({ d }: { d: AdminDashboard }) {
  const fmt = useFormat();
  const e = d.nextEvent;
  if (!e) {
    return (
      <Card aria-labelledby="evt-title">
        <CardHeader id="evt-title" title="Next event" />
        <EmptyState
          compact
          icon={CalendarDays}
          title="Nothing scheduled"
          description="Plan a class, workshop or challenge for your members."
          action={
            <ButtonLink to="/events/new" icon={CalendarPlus} size="sm">
              New event
            </ButtonLink>
          }
        />
      </Card>
    );
  }
  const date = parseISODate(e.date);
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), e.startHour, e.startMinute);
  return (
    <Card aria-labelledby="evt-title">
      <CardHeader id="evt-title" title="Next event" subtitle={e.daysAway === 0 ? 'Happening today' : `Starts ${relativeDays(e.daysAway)}`} />
      <div className={styles.event}>
        <span className={styles.dateTile} aria-hidden>
          <span className={styles.dateDay}>{date.getDate()}</span>
          <span className={styles.dateMonth}>{fmt.date(date, 'month')}</span>
        </span>
        <div className={styles.rowText} style={{ gap: 4 }}>
          <Link to={`/events/${e.id}`} className={styles.eventTitle}>
            {e.title}
          </Link>
          <span className={styles.rowMeta} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <span>
              <Clock size={12} aria-hidden /> {fmt.date(date, 'short')}, {fmt.time(start)} · {e.durationMins} min
            </span>
            <span>
              <UserRound size={12} aria-hidden /> {e.host}
            </span>
            <span>
              <MapPin size={12} aria-hidden /> {e.location}
            </span>
          </span>
          <span>
            <Pill tone="brand">{KIND_LABEL[e.kind]}</Pill>
          </span>
        </div>
      </div>
      <div>
        <div className={styles.meterRow}>
          <span className="label tabular">
            {e.registered} of {e.capacity} booked
          </span>
          <span className="labelSm muted tabular" style={{ fontWeight: 500 }}>
            {e.spotsLeft === 0 ? 'Full' : `${plural(e.spotsLeft, 'spot')} left`}
          </span>
        </div>
        <Meter value={e.registered} max={e.capacity} label={`${e.registered} of ${e.capacity} spots booked`} />
      </div>
      {d.laterEvents.length ? (
        <div>
          <h3 className="label muted" style={{ marginBottom: 4 }}>
            Later
          </h3>
          <ul className={styles.laterList}>
            {d.laterEvents.map((l) => (
              <li key={l.id} className={styles.later}>
                <Link to={`/events/${l.id}`}>{l.title}</Link>
                <span className="labelSm muted tabular" style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                  {fmt.date(l.date, 'short')} · {l.registered}/{l.capacity}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <CardFooter>
        <span className="bodySm muted">{e.daysAway === 0 ? 'Check in attendees at the door' : 'Share the RSVP link with members'}</span>
        <FootLink to="/events">All events</FootLink>
      </CardFooter>
    </Card>
  );
}

export function BirthdaysCard({ d }: { d: AdminDashboard }) {
  return (
    <Card aria-labelledby="bday-title">
      <CardHeader id="bday-title" title="Birthdays this week" subtitle="Members celebrating in the next 7 days" />
      {d.birthdaysThisWeek.length === 0 ? (
        <EmptyState compact icon={Cake} title="No birthdays this week" />
      ) : (
        <ul className={styles.list}>
          {d.birthdaysThisWeek.map((b) => (
            <li key={b.id} className={styles.row}>
              <Avatar name={b.name} />
              <span className={styles.rowText}>
                <Link to={`/members/${b.id}`} className={styles.rowName}>
                  {b.name}
                </Link>
                <span className={styles.rowMeta}>Turns {b.turning}</span>
              </span>
              {b.daysAway === 0 ? (
                <Pill tone="brand" icon={PartyPopper}>
                  Today
                </Pill>
              ) : (
                <Pill tone="neutral">{cap(relativeDays(b.daysAway))}</Pill>
              )}
            </li>
          ))}
        </ul>
      )}
      <CardFooter>
        <span className="bodySm muted">Send wishes from the birthdays page</span>
        <FootLink to="/birthdays">All birthdays</FootLink>
      </CardFooter>
    </Card>
  );
}
