import { BadgePercent, Plus } from 'lucide-react';

import { PageHeader, PageStack } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { Card, CardLink } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Pill, type Tone } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { useOffers, type OfferItem } from '@/hooks/use-data';
import { useFormat, type Formatters } from '@/hooks/use-format';
import { offerValueText, type OfferState } from '@/lib/offers';

import styles from './offers.module.css';

export const OFFER_STATE: Record<OfferState, { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'success' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  ended: { label: 'Ended', tone: 'neutral' },
  'used-up': { label: 'All used', tone: 'warning' },
};

export function appliesText(o: OfferItem) {
  const who = o.forNew && o.forRenewals ? 'New members & renewals' : o.forNew ? 'New members' : 'Renewals';
  const plans = o.plans.length ? o.plans.map((p) => p.replace('_', '-').replace(/^./, (c) => c.toUpperCase())).join(', ') : 'All plans';
  return `${who} · ${plans}`;
}

export function OffersPage() {
  const q = useOffers();
  const fmt = useFormat();
  const actions = (
    <ButtonLink to="/offers/new" variant="primary" icon={Plus}>
      New offer
    </ButtonLink>
  );
  if (q.status === 'error')
    return (
      <PageStack>
        <PageHeader actions={actions} />
        <Card>
          <ErrorState title="Couldn’t load offers" error={q.error} onRetry={q.retry} />
        </Card>
      </PageStack>
    );
  if (!q.data)
    return (
      <PageStack>
        <span className="srOnly" role="status">
          Loading offers…
        </span>
        <div className={styles.cards}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={220} radius="var(--radius-lg)" />
          ))}
        </div>
      </PageStack>
    );
  const groups: { key: string; title: string; rows: OfferItem[] }[] = [
    { key: 'active', title: 'Active', rows: q.data.rows.filter((o) => o.state === 'active') },
    { key: 'scheduled', title: 'Scheduled', rows: q.data.rows.filter((o) => o.state === 'scheduled') },
    { key: 'ended', title: 'Ended', rows: q.data.rows.filter((o) => o.state === 'ended' || o.state === 'used-up') },
  ];
  return (
    <PageStack className="fadeIn">
      <PageHeader description="Discounts and free days you can send to members on WhatsApp and apply at the desk." actions={actions} />
      {q.data.rows.length === 0 ? (
        <Card>
          <EmptyState icon={BadgePercent} title="No offers yet" description="Create one, then send it to lapsed or expiring members in a few taps." action={actions} />
        </Card>
      ) : (
        groups
          .filter((g) => g.rows.length)
          .map((g) => (
            <section key={g.key} className={styles.section} aria-labelledby={`of-${g.key}`}>
              <h2 className="title2" id={`of-${g.key}`}>
                {g.title} <span className="muted tabular">{g.rows.length}</span>
              </h2>
              <ul className={styles.cards}>
                {g.rows.map((o) => (
                  <li key={o.id}>
                    <OfferCard o={o} fmt={fmt} />
                  </li>
                ))}
              </ul>
            </section>
          ))
      )}
    </PageStack>
  );
}

/** Whole-card link (no buttons inside). */
function OfferCard({ o, fmt }: { o: OfferItem; fmt: Formatters }) {
  return (
    <CardLink to={`/offers/${o.id}`} className={styles.offer} aria-label={`${o.title}: ${offerValueText(o, fmt.money)}, code ${o.code}, ${OFFER_STATE[o.state].label}`}>
      <div className={styles.top}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <span className="title2">{o.title}</span>
          <span className={styles.value}>{offerValueText(o, fmt.money)}</span>
        </div>
        <Pill tone={OFFER_STATE[o.state].tone} dot>
          {OFFER_STATE[o.state].label}
        </Pill>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <span className={styles.code}>{o.code}</span>
        <span className="labelSm muted" style={{ fontWeight: 500 }}>
          {fmt.date(o.validFrom, 'short')} – {fmt.date(o.validTo, 'short')}
        </span>
      </div>
      <span className="bodySm muted">{appliesText(o)}</span>
      <div className={styles.metrics}>
        <span className={styles.metric}>
          <span className="labelSm muted">Sent</span>
          <span className="label tabular">{o.sent}</span>
        </span>
        <span className={styles.metric}>
          <span className="labelSm muted">Used</span>
          <span className="label tabular">
            {o.redeemed}
            {o.maxRedemptions ? ` / ${o.maxRedemptions}` : ''}
          </span>
        </span>
        <span className={styles.metric}>
          <span className="labelSm muted">Revenue</span>
          <span className="label tabular">{fmt.moneyShort(o.revenue)}</span>
        </span>
      </div>
    </CardLink>
  );
}
