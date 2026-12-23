import { Gift, Percent, Trophy, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { plural } from '@shared/lib/format';

import { DataTable, TableTabsSkeleton, type TableFilter } from '@/components/layout/data-table';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { RewardDrawer } from '@/components/referrals/reward-drawer';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Pill, type Tone } from '@/components/ui/pill';
import { Stat } from '@/components/ui/stat';
import { rowLinkClass, Table, type Column } from '@/components/ui/table';
import { ViewTabs } from '@/components/ui/tabs';
import { useReferrals, type ReferralItem, type ReferralStatus, type ReferralsOverview } from '@/hooks/use-data';
import { useFormat, type Formatters } from '@/hooks/use-format';
import cell from '@/routes/table-cells.module.css';

import styles from './fees.module.css';

export const REFERRAL_STATUS: Record<ReferralStatus, { label: string; tone: Tone }> = {
  lead: { label: 'Lead', tone: 'info' },
  joined: { label: 'Joined · awaiting payment', tone: 'neutral' },
  ready: { label: 'Ready to reward', tone: 'warning' },
  rewarded: { label: 'Rewarded', tone: 'success' },
  declined: { label: 'No reward', tone: 'neutral' },
};

export function rewardText(r: ReferralItem, fmt: Formatters) {
  const w = r.reward;
  if (!w) return '—';
  if (w.type === 'days') return `${w.days} free days${w.appliedNow ? '' : ' (saved)'}`;
  if (w.type === 'amount') return `${fmt.money(w.amount)} off`;
  if (w.type === 'percent') return `${w.percent}% off`;
  return 'No reward';
}

type Tab = 'reward' | 'all' | 'top';

export function ReferralsPage() {
  const q = useReferrals();
  const fmt = useFormat();
  const [params] = useSearchParams();
  const [rewarding, setRewarding] = useState<ReferralItem | null>(null);

  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load referrals" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (!q.data) return <TableTabsSkeleton stats={4} />;
  const d = q.data;
  const ready = d.rows.filter((r) => r.status === 'ready');
  const tab: Tab = params.get('tab') === 'all' ? 'all' : params.get('tab') === 'top' ? 'top' : 'reward';
  const month = d.today.slice(0, 7);
  const joined = d.rows.filter((r) => r.memberId).length;

  return (
    <PageStack className="fadeIn">
      <PageHeader description="Members who bring friends. You choose each reward once the new member has paid." />
      <StatRow label="Referral summary">
        <Card>
          <Stat label="Referrals this month" icon={UserPlus} value={d.rows.filter((r) => r.createdOn.startsWith(month)).length} format={fmt.number} size="display3" meta={`${d.rows.length} all time`} />
        </Card>
        <Card>
          <Stat label="Joined" icon={Trophy} value={joined} format={fmt.number} size="display3" meta="Became members" />
        </Card>
        <Card>
          <Stat label="Conversion" icon={Percent} value={d.rows.length ? Math.round((joined / d.rows.length) * 100) : 0} format={(n) => `${n}%`} size="display3" meta="Referred people who joined" />
        </Card>
        <Card>
          <Stat
            label="Rewards given"
            icon={Gift}
            value={d.daysGiven}
            format={(n) => `${n} days`}
            size="display3"
            meta={d.moneyGiven ? `plus ${fmt.money(d.moneyGiven)} in discounts` : `${plural(d.rows.filter((r) => r.status === 'rewarded').length, 'reward')}`}
          />
        </Card>
      </StatRow>
      <section className={styles.tables} aria-label="Referral views">
        <ViewTabs<Tab>
          label="Referral views"
          value={tab}
          options={[
            { value: 'reward', label: 'To reward', count: ready.length },
            { value: 'all', label: 'All referrals', count: d.rows.length },
            { value: 'top', label: 'Top referrers' },
          ]}
        />
        {tab === 'reward' ? <ToReward rows={ready} onReward={setRewarding} /> : tab === 'all' ? <AllReferrals rows={d.rows} /> : <Leaders d={d} />}
      </section>
      <RewardDrawer referral={rewarding} last={d.lastReward} onClose={() => setRewarding(null)} />
    </PageStack>
  );
}

function ToReward({ rows, onReward }: { rows: ReferralItem[]; onReward: (r: ReferralItem) => void }) {
  const fmt = useFormat();
  if (!rows.length)
    return (
      <Card>
        <EmptyState icon={Gift} title="Nothing to reward right now" description="When a referred member makes their first payment, they show up here for you to reward the person who brought them." />
      </Card>
    );
  return (
    <Table
      caption="Referrals ready to reward"
      stickyHeader={false}
      rows={rows}
      rowKey={(r) => r.id}
      columns={[
        {
          key: 'referrer',
          header: 'Referred by',
          cell: (r) => (
            <span className={cell.member}>
              <Avatar name={r.referrerName} />
              <span className={cell.stack}>
                <Link to={`/members/${r.referrerId}`} className={rowLinkClass}>
                  {r.referrerName}
                </Link>
                <span className={cell.sub}>{r.referrerPhone}</span>
              </span>
            </span>
          ),
        },
        {
          key: 'joined',
          header: 'Brought in',
          cell: (r) =>
            r.memberId ? (
              <Link to={`/members/${r.memberId}`} className={rowLinkClass}>
                {r.referredMemberName ?? r.referredName}
              </Link>
            ) : (
              r.referredName
            ),
        },
        { key: 'on', header: 'Referred on', hideBelow: 'sm', cell: (r) => fmt.date(r.createdOn) },
        {
          key: 'action',
          header: 'Action',
          align: 'right',
          cell: (r) => (
            <Button size="sm" variant="primary" icon={Gift} aria-label={`Reward ${r.referrerName}`} onClick={() => onReward(r)}>
              Reward
            </Button>
          ),
        },
      ]}
    />
  );
}

function AllReferrals({ rows }: { rows: ReferralItem[] }) {
  const fmt = useFormat();
  const filters: TableFilter<ReferralItem>[] = [
    { value: 'all', label: 'All', test: () => true },
    ...(Object.keys(REFERRAL_STATUS) as ReferralStatus[]).map((s) => ({ value: s, label: REFERRAL_STATUS[s].label.split(' ·')[0], test: (r: ReferralItem) => r.status === s })),
  ];
  const columns: Column<ReferralItem>[] = [
    {
      key: 'referred',
      header: 'Referred person',
      sortable: true,
      cell: (r) => (
        <span className={cell.stack}>
          {r.memberId ? (
            <Link to={`/members/${r.memberId}`} className={rowLinkClass}>
              {r.referredName}
            </Link>
          ) : r.inquiryId ? (
            <Link to={`/inquiries/${r.inquiryId}`} className={rowLinkClass}>
              {r.referredName}
            </Link>
          ) : (
            <span>{r.referredName}</span>
          )}
          <span className={cell.sub}>{r.referredPhone}</span>
        </span>
      ),
    },
    {
      key: 'referrer',
      header: 'Referred by',
      sortable: true,
      cell: (r) => (
        <Link to={`/members/${r.referrerId}`} className={rowLinkClass}>
          {r.referrerName}
        </Link>
      ),
    },
    { key: 'on', header: 'Date', sortable: true, hideBelow: 'sm', cell: (r) => <span className={cell.nowrap}>{fmt.date(r.createdOn)}</span> },
    { key: 'status', header: 'Status', cell: (r) => <Pill tone={REFERRAL_STATUS[r.status].tone} dot>{REFERRAL_STATUS[r.status].label}</Pill> },
    { key: 'reward', header: 'Reward', hideBelow: 'md', cell: (r) => rewardText(r, fmt) },
  ];
  return (
    <DataTable
      caption="All referrals"
      noun="referrals"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      rowHref={(r) => (r.memberId ? `/members/${r.memberId}` : r.inquiryId ? `/inquiries/${r.inquiryId}` : `/members/${r.referrerId}`)}
      filters={filters}
      searchText={(r) => `${r.referredName} ${r.referrerName} ${r.referredPhone.replace(/\D/g, '')}`}
      searchLabel="Search name or phone"
      sorters={{
        referred: (a, b) => a.referredName.localeCompare(b.referredName),
        referrer: (a, b) => a.referrerName.localeCompare(b.referrerName),
        on: (a, b) => a.createdOn.localeCompare(b.createdOn),
      }}
      defaultSort={{ key: 'on', dir: 'desc' }}
    />
  );
}

function Leaders({ d }: { d: ReferralsOverview }) {
  if (!d.leaders.length)
    return (
      <Card>
        <EmptyState icon={Trophy} title="No referrers yet" />
      </Card>
    );
  return (
    <Table
      caption="Top referrers"
      stickyHeader={false}
      rows={d.leaders.slice(0, 25)}
      rowKey={(l) => l.memberId}
      rowHref={(l) => `/members/${l.memberId}`}
      columns={[
        { key: 'rank', header: '#', width: 48, cell: (l) => <span className={cell.money}>{d.leaders.indexOf(l) + 1}</span> },
        {
          key: 'name',
          header: 'Member',
          cell: (l) => (
            <span className={cell.member}>
              <Avatar name={l.name} />
              <Link to={`/members/${l.memberId}`} className={rowLinkClass}>
                {l.name}
              </Link>
            </span>
          ),
        },
        { key: 'joined', header: 'Joined', align: 'right', cell: (l) => <span className={cell.money}>{l.joined}</span> },
        { key: 'total', header: 'Referred', align: 'right', cell: (l) => l.total },
        { key: 'rewards', header: 'Rewarded', align: 'right', hideBelow: 'sm', cell: (l) => l.rewards },
      ]}
    />
  );
}
