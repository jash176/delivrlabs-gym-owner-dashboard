import { CalendarX, Clock, MapPin, UserRound, Users } from 'lucide-react';
import { Link, useParams } from 'react-router';

import { Meter } from '@/components/charts/ring';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { Stat } from '@/components/ui/stat';
import { rowLinkClass, Table } from '@/components/ui/table';
import { useEvent, type Attendee, type EventItem } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { KIND_LABEL, whenText } from '@/routes/events';
import cell from '@/routes/table-cells.module.css';

import styles from './member-detail.module.css';

export function EventDetailPage() {
  const { id = '' } = useParams();
  const q = useEvent(id);
  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load this event" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (q.status === 'loading')
    return (
      <PageStack>
        <span className="srOnly" role="status">
          Loading event…
        </span>
        <Skeleton width={90} height={14} />
        <Skeleton height={120} radius="var(--radius-lg)" />
        <Skeleton height={260} radius="var(--radius-lg)" />
      </PageStack>
    );
  if (!q.data)
    return (
      <Card>
        <EmptyState icon={CalendarX} title="Event not found" action={<ButtonLink to="/events">Back to events</ButtonLink>} />
      </Card>
    );
  return <View event={q.data.event} attendees={q.data.attendees} />;
}

function View({ event: e, attendees }: { event: EventItem; attendees: Attendee[] }) {
  const fmt = useFormat();
  const past = e.state === 'past';
  const fill = Math.round((e.registered / e.capacity) * 100);

  return (
    <PageStack className="fadeIn">
      <PageHeader back={{ to: '/events', label: 'Events' }} />
      <Card>
        <div className={styles.whoText}>
          <div className={styles.nameRow}>
            <h2 className="title1">{e.title}</h2>
            <Pill tone="brand">{KIND_LABEL[e.kind]}</Pill>
            {e.state === 'today' ? <Pill tone="success" dot>Happening today</Pill> : past ? <Pill>Completed</Pill> : null}
          </div>
          <p className="bodySm muted" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
            <span>
              <Clock size={13} aria-hidden /> {whenText(e, fmt)}
            </span>
            <span>
              <UserRound size={13} aria-hidden /> {e.host}
            </span>
            <span>
              <MapPin size={13} aria-hidden /> {e.location}
            </span>
          </p>
        </div>
      </Card>
      <StatRow label="Event summary">
        <Card>
          <Stat label={past ? 'Registered' : 'Booked'} icon={Users} value={e.registered} format={fmt.number} size="display3" meta={`of ${e.capacity} places`} />
        </Card>
        <Card>
          <Stat label={past ? 'Empty places' : 'Spots left'} icon={Users} value={e.spotsLeft} format={fmt.number} size="display3" meta={e.spotsLeft === 0 ? 'Fully booked' : `${fill}% full`} />
        </Card>
        <Card aria-labelledby="fill-title">
          <h3 className="label muted" id="fill-title">
            Capacity
          </h3>
          <p className="display3">{fill}%</p>
          <Meter value={e.registered} max={e.capacity} label={`${e.registered} of ${e.capacity} spots booked`} />
        </Card>
      </StatRow>
      <Card aria-labelledby="att-title">
        <CardHeader id="att-title" title={past ? 'Registered members' : 'Booked members'} subtitle={`${attendees.length} members`} />
        {attendees.length === 0 ? (
          <EmptyState compact icon={Users} title="No bookings yet" />
        ) : (
          <Table
            caption={`Members booked on ${e.title}`}
            compact
            stickyHeader={false}
            rows={attendees}
            rowKey={(a) => a.id}
            rowHref={(a) => `/members/${a.id}`}
            columns={[
              {
                key: 'name',
                header: 'Member',
                cell: (a) => (
                  <span className={cell.member}>
                    <Avatar name={a.name} size="sm" />
                    <Link to={`/members/${a.id}`} className={rowLinkClass}>
                      {a.name}
                    </Link>
                  </span>
                ),
              },
              { key: 'phone', header: 'Phone', hideBelow: 'sm', cell: (a) => a.phone },
              { key: 'plan', header: 'Plan', cell: (a) => a.planName },
            ]}
          />
        )}
      </Card>
    </PageStack>
  );
}
