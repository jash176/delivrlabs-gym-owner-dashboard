import { CalendarDays, CalendarPlus, Clock, MapPin, UserRound } from 'lucide-react';

import { parseISODate, plural, relativeDays } from '@shared/lib/format';

import { Meter } from '@/components/charts/ring';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { Card, CardLink } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { useEvents, type EventItem } from '@/hooks/use-data';
import { useFormat, type Formatters } from '@/hooks/use-format';

import dash from '@/components/dashboard/dashboard.module.css';
import styles from './events.module.css';

export const KIND_LABEL = { class: 'Class', workshop: 'Workshop', challenge: 'Challenge', social: 'Social' } as const;

export const eventStart = (e: Pick<EventItem, 'date' | 'startHour' | 'startMinute'>) => {
  const d = parseISODate(e.date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), e.startHour, e.startMinute);
};

export function whenText(e: EventItem, fmt: Formatters) {
  const day = e.state === 'today' ? 'Today' : fmt.date(e.date, 'short');
  return `${day}, ${fmt.time(eventStart(e))} · ${e.durationMins} min`;
}

export function EventsPage() {
  const q = useEvents();
  const fmt = useFormat();

  const actions = (
    <ButtonLink to="/events/new" variant="primary" icon={CalendarPlus}>
      New event
    </ButtonLink>
  );

  if (q.status === 'error')
    return (
      <PageStack>
        <PageHeader actions={actions} />
        <Card>
          <ErrorState title="Couldn’t load events" error={q.error} onRetry={q.retry} />
        </Card>
      </PageStack>
    );
  if (!q.data)
    return (
      <PageStack>
        <span className="srOnly" role="status">
          Loading events…
        </span>
        <div className={styles.cards}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={210} radius="var(--radius-lg)" />
          ))}
        </div>
      </PageStack>
    );

  const upcoming = q.data.rows.filter((e) => e.state !== 'past').sort((a, b) => a.date.localeCompare(b.date));
  const past = q.data.rows.filter((e) => e.state === 'past').sort((a, b) => b.date.localeCompare(a.date));

  return (
    <PageStack className="fadeIn">
      <PageHeader description="Classes, workshops and challenges for your members." actions={actions} />
      <section className={styles.section} aria-labelledby="ev-up">
        <h2 className="title2" id="ev-up">
          Upcoming <span className="muted tabular">{upcoming.length}</span>
        </h2>
        {upcoming.length === 0 ? (
          <Card>
            <EmptyState
              icon={CalendarDays}
              title="Nothing scheduled"
              description="Plan a class, workshop or challenge."
              action={
                <ButtonLink to="/events/new" icon={CalendarPlus}>
                  New event
                </ButtonLink>
              }
            />
          </Card>
        ) : (
          <ul className={styles.cards}>
            {upcoming.map((e) => (
              <li key={e.id}>
                <EventCard e={e} fmt={fmt} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {past.length ? (
        <section className={styles.section} aria-labelledby="ev-past">
          <h2 className="title2" id="ev-past">
            Past <span className="muted tabular">{past.length}</span>
          </h2>
          <ul className={styles.cards}>
            {past.map((e) => (
              <li key={e.id}>
                <EventCard e={e} fmt={fmt} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageStack>
  );
}

/** Whole-card link: it contains no buttons or links of its own. */
function EventCard({ e, fmt }: { e: EventItem; fmt: Formatters }) {
  const date = parseISODate(e.date);
  return (
    <CardLink to={`/events/${e.id}`} className={`${styles.event} ${e.state === 'past' ? styles.past : ''}`} aria-label={`${e.title}, ${whenText(e, fmt)}, ${e.registered} of ${e.capacity} booked`}>
      <div className={styles.top}>
        <span className={dash.dateTile} aria-hidden>
          <span className={dash.dateDay}>{date.getDate()}</span>
          <span className={dash.dateMonth}>{fmt.date(date, 'month')}</span>
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <span className={styles.title}>{e.title}</span>
          <span className={styles.meta}>
            <span>
              <Clock size={13} aria-hidden /> {whenText(e, fmt)}
            </span>
            <span>
              <UserRound size={13} aria-hidden /> {e.host}
            </span>
            <span>
              <MapPin size={13} aria-hidden /> {e.location}
            </span>
          </span>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Pill tone="brand">{KIND_LABEL[e.kind]}</Pill>
            {e.state === 'today' ? <Pill tone="success" dot>Happening today</Pill> : e.state === 'upcoming' ? <Pill>{relativeDays(e.daysAway)}</Pill> : <Pill>Completed</Pill>}
          </span>
        </div>
      </div>
      <div style={{ marginTop: 'auto' }}>
        <div className={styles.meterRow}>
          <span className="label tabular">
            {e.registered} of {e.capacity} {e.state === 'past' ? 'registered' : 'booked'}
          </span>
          <span className="labelSm muted tabular" style={{ fontWeight: 500 }}>
            {e.state === 'past' ? `${Math.round((e.registered / e.capacity) * 100)}% full` : e.spotsLeft === 0 ? 'Full' : `${plural(e.spotsLeft, 'spot')} left`}
          </span>
        </div>
        <Meter value={e.registered} max={e.capacity} label={`${e.registered} of ${e.capacity} spots booked`} />
      </div>
    </CardLink>
  );
}
