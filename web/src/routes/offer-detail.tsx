import { BadgePercent, Check, MessageCircle, Pencil, Send, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { useGym } from '@/app/config-context';
import { Meter } from '@/components/charts/ring';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { ButtonAnchor, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { SegmentedControl } from '@/components/ui/inputs';
import { Pill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { Stat } from '@/components/ui/stat';
import { rowLinkClass, Table } from '@/components/ui/table';
import { useMarkOfferSent, useOffer, useOfferAudience, type Audience, type AudiencePerson, type OfferItem } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { fillTemplate, offerValueText } from '@/lib/offers';
import { whatsappLink } from '@/lib/receipt-text';
import cell from '@/routes/table-cells.module.css';

import { appliesText, OFFER_STATE } from './offers';
import styles from './offers.module.css';

const AUDIENCES = [
  { value: 'expiring', label: 'Expiring in 30 days' },
  { value: 'lapsed', label: 'Lapsed (90 days)' },
  { value: 'active', label: 'All active' },
  { value: 'inquiries', label: 'Open inquiries' },
  { value: 'birthdays', label: 'Birthdays this month' },
] as const;

export function OfferDetailPage() {
  const { id = '' } = useParams();
  const q = useOffer(id);
  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load this offer" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (q.status === 'loading')
    return (
      <PageStack>
        <span className="srOnly" role="status">
          Loading offer…
        </span>
        <Skeleton height={140} radius="var(--radius-lg)" />
        <Skeleton height={360} radius="var(--radius-lg)" />
      </PageStack>
    );
  if (!q.data)
    return (
      <Card>
        <EmptyState icon={BadgePercent} title="Offer not found" action={<ButtonLink to="/offers">All offers</ButtonLink>} />
      </Card>
    );
  return <View o={q.data.offer} />;
}

function View({ o }: { o: OfferItem }) {
  const fmt = useFormat();
  const state = OFFER_STATE[o.state];
  return (
    <PageStack className="fadeIn">
      <PageHeader
        back={{ to: '/offers', label: 'Offers' }}
        actions={
          <ButtonLink to={`/offers/${o.id}/edit`} icon={Pencil}>
            Edit
          </ButtonLink>
        }
      />
      <Card>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <h2 className="title1">{o.title}</h2>
              <Pill tone={state.tone} dot>
                {state.label}
              </Pill>
            </div>
            <span className={styles.value}>{offerValueText(o, fmt.money)}</span>
            <span className="bodySm muted">
              {appliesText(o)} · {fmt.date(o.validFrom)} – {fmt.date(o.validTo)}
            </span>
          </div>
          <span className={styles.code} aria-label={`Code ${o.code}`}>
            {o.code}
          </span>
        </div>
      </Card>
      <StatRow label="Offer performance">
        <Card>
          <Stat label="Sent" icon={Send} value={o.sent} format={fmt.number} size="display3" meta="People messaged" />
        </Card>
        <Card>
          <Stat label="Used" icon={Users} value={o.redeemed} format={fmt.number} size="display3" meta={o.maxRedemptions ? `of ${o.maxRedemptions} allowed` : 'No limit'} />
        </Card>
        <Card>
          <Stat label="Revenue" icon={BadgePercent} value={o.revenue} format={fmt.money} size="display3" meta="Paid on receipts with this offer" />
        </Card>
      </StatRow>
      {o.state === 'ended' || o.state === 'used-up' ? (
        <Card>
          <EmptyState compact icon={BadgePercent} title="This offer can’t be sent" description={o.state === 'ended' ? 'It has ended. Edit the dates to run it again.' : 'Every use has been taken.'} />
        </Card>
      ) : (
        <SendSection o={o} />
      )}
    </PageStack>
  );
}

function SendSection({ o }: { o: OfferItem }) {
  const fmt = useFormat();
  const gym = useGym();
  const [audience, setAudience] = useState<Audience>(o.forRenewals ? 'expiring' : 'inquiries');
  const q = useOfferAudience(o.id, audience);
  const mark = useMarkOfferSent();
  const people = q.data ?? [];
  const sent = people.filter((p) => p.sentOn).length;
  const message = (p: AudiencePerson) =>
    fillTemplate(o.message, { name: p.firstName, offer: offerValueText(o, fmt.money), code: o.code, validTill: fmt.date(o.validTo, 'short'), gym: gym.shortName });

  return (
    <Card aria-labelledby="of-send">
      <CardHeader id="of-send" title="Send on WhatsApp" subtitle="Each button opens WhatsApp with a personal message. Tap Send there, then come back for the next." />
      <SegmentedControl<Audience> label="Audience" options={AUDIENCES} value={audience} onChange={setAudience} />
      {o.state === 'scheduled' ? <p className="bodySm muted">Starts {fmt.date(o.validFrom)}. You can tell people about it now.</p> : null}
      {!q.data ? (
        <Skeleton height={200} />
      ) : people.length === 0 ? (
        <EmptyState compact icon={Users} title="Nobody in this group" />
      ) : (
        <>
          <div className={styles.progress}>
            <span className="label tabular">
              {sent} of {people.length} sent
            </span>
            <Meter value={sent} max={people.length} label={`${sent} of ${people.length} sent`} />
          </div>
          <Table
            caption={`People to send ${o.code} to`}
            compact
            stickyHeader={false}
            rows={people}
            rowKey={(p) => `${p.kind}:${p.id}`}
            columns={[
              {
                key: 'name',
                header: 'Name',
                cell: (p) => (
                  <span className={cell.stack}>
                    <Link to={p.kind === 'member' ? `/members/${p.id}` : `/inquiries/${p.id}`} className={rowLinkClass}>
                      {p.name}
                    </Link>
                    <span className={cell.sub}>{p.phone}</span>
                  </span>
                ),
              },
              { key: 'detail', header: 'Status', hideBelow: 'sm', cell: (p) => <span className={cell.sub}>{p.detail}</span> },
              {
                key: 'sent',
                header: 'Sent',
                cell: (p) =>
                  p.sentOn ? (
                    <Pill tone="success" icon={Check}>
                      {fmt.date(p.sentOn, 'short')}
                    </Pill>
                  ) : (
                    <span className={cell.sub}>—</span>
                  ),
              },
              {
                key: 'action',
                header: 'Action',
                align: 'right',
                cell: (p) => (
                  <ButtonAnchor
                    size="sm"
                    variant={p.sentOn ? 'ghost' : 'primary'}
                    icon={MessageCircle}
                    href={whatsappLink(p.phone, message(p))}
                    aria-label={`${p.sentOn ? 'Send again to' : 'Send to'} ${p.name} on WhatsApp (opens in a new tab)`}
                    onClick={() => mark.mutate({ offerId: o.id, kind: p.kind, id: p.id })}>
                    {p.sentOn ? 'Send again' : 'Send'}
                  </ButtonAnchor>
                ),
              },
            ]}
          />
        </>
      )}
    </Card>
  );
}
