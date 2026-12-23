import { CalendarClock, CircleCheck, MessageSquareText, Percent, UserPlus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';

import { plural } from '@shared/lib/format';

import { LeadFormBuilder } from '@/components/leads/lead-form-builder';
import { DataTable, TableTabsSkeleton, type TableFilter } from '@/components/layout/data-table';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Pill, type Tone } from '@/components/ui/pill';
import { Stat } from '@/components/ui/stat';
import { rowLinkClass, type Column } from '@/components/ui/table';
import { ViewTabs } from '@/components/ui/tabs';
import { useInquiries, type InquiryItem, type InquiryStatus } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import cell from '@/routes/table-cells.module.css';

export const INQUIRY_STATUS: Record<InquiryStatus, { label: string; tone: Tone }> = {
  new: { label: 'New', tone: 'info' },
  follow_up: { label: 'Follow-up', tone: 'warning' },
  converted: { label: 'Converted', tone: 'success' },
  lost: { label: 'Lost', tone: 'neutral' },
};

const open = (q: InquiryItem) => q.status === 'new' || q.status === 'follow_up';

const FILTERS: TableFilter<InquiryItem>[] = [
  { value: 'all', label: 'All', test: () => true },
  { value: 'due', label: 'Follow-up due', test: (q) => q.due },
  { value: 'form', label: 'From form', test: (q) => q.fromForm },
  { value: 'new', label: 'New', test: (q) => q.status === 'new' },
  { value: 'follow_up', label: 'Follow-up', test: (q) => q.status === 'follow_up' },
  { value: 'converted', label: 'Converted', test: (q) => q.status === 'converted' },
  { value: 'lost', label: 'Lost', test: (q) => q.status === 'lost' },
];

export function followUpText(q: Pick<InquiryItem, 'followUpIn' | 'status'>): string {
  if (q.status === 'converted' || q.status === 'lost') return 'Closed';
  if (q.followUpIn === 0) return 'Today';
  if (q.followUpIn === 1) return 'Tomorrow';
  return q.followUpIn > 1 ? `In ${q.followUpIn} days` : `${-q.followUpIn} day${q.followUpIn === -1 ? '' : 's'} overdue`;
}

const CHANNEL_NAME: Record<string, string> = { instagram: 'Instagram', whatsapp: 'WhatsApp', google: 'Google', poster: 'Poster QR' };

export function sourceText(r: Pick<InquiryItem, 'fromForm' | 'channel' | 'source'>) {
  if (!r.fromForm) return r.source;
  return r.channel ? `Lead form · ${CHANNEL_NAME[r.channel] ?? r.channel}` : 'Lead form';
}

type Tab = 'list' | 'form';

export function InquiriesPage() {
  const [params] = useSearchParams();
  const tab: Tab = params.get('tab') === 'form' ? 'form' : 'list';
  const q = useInquiries();
  const unread = q.data?.rows.filter((r) => r.unread).length ?? 0;
  return (
    <PageStack className="fadeIn">
      <PageHeader
        description="Leads from your form, walk-ins, Instagram and referrals, and who to follow up with."
        actions={
          <ButtonLink to="/inquiries/new" variant="primary" icon={UserPlus}>
            Add inquiry
          </ButtonLink>
        }
      />
      <ViewTabs<Tab>
        label="Inquiry views"
        value={tab}
        options={[
          { value: 'list', label: 'Inquiries', count: unread || undefined },
          { value: 'form', label: 'Lead form' },
        ]}
      />
      {tab === 'form' ? <LeadFormBuilder /> : <InquiriesList />}
    </PageStack>
  );
}

function InquiriesList() {
  const q = useInquiries();
  const fmt = useFormat();

  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load inquiries" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (!q.data) return <TableTabsSkeleton stats />;

  const rows = q.data.rows;
  const month = q.data.today.slice(0, 7);
  const converted = rows.filter((r) => r.status === 'converted');
  const closed = converted.length + rows.filter((r) => r.status === 'lost').length;

  const columns: Column<InquiryItem>[] = [
    {
      key: 'name',
      header: 'Lead',
      sortable: true,
      cell: (r) => (
        <span className={cell.stack}>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Link to={`/inquiries/${r.id}`} className={rowLinkClass}>
              {r.name}
            </Link>
            {r.unread ? (
              <Pill tone="brand" size="sm">
                New from form
              </Pill>
            ) : null}
          </span>
          <span className={cell.sub}>{r.phone}</span>
        </span>
      ),
    },
    { key: 'interest', header: 'Interested in', sortable: true, hideBelow: 'sm', cell: (r) => r.interest },
    { key: 'source', header: 'Source', sortable: true, hideBelow: 'md', cell: (r) => sourceText(r) },
    { key: 'created', header: 'Enquired', sortable: true, hideBelow: 'md', cell: (r) => <span className={cell.nowrap}>{fmt.date(r.createdOn, 'short')}</span> },
    {
      key: 'followup',
      header: 'Follow-up',
      sortable: true,
      cell: (r) => (
        <span className={cell.stack}>
          <span className={cell.nowrap}>{open(r) ? fmt.date(r.followUpOn, 'short') : '—'}</span>
          <span className={r.due ? cell.due : cell.sub} style={r.due ? { fontSize: 'var(--type-label-sm)' } : undefined}>
            {followUpText(r)}
          </span>
        </span>
      ),
    },
    { key: 'status', header: 'Status', sortable: true, cell: (r) => <Pill tone={INQUIRY_STATUS[r.status].tone} dot>{INQUIRY_STATUS[r.status].label}</Pill> },
  ];

  return (
    <>
      <StatRow label="Inquiries summary">
        <Card>
          <Stat label="Open leads" icon={MessageSquareText} value={rows.filter(open).length} format={fmt.number} size="display3" meta="New or in follow-up" />
        </Card>
        <Card>
          <Stat label="Follow-ups due" icon={CalendarClock} value={rows.filter((r) => r.due).length} format={fmt.number} size="display3" meta="Today or overdue" />
        </Card>
        <Card>
          <Stat label="Converted this month" icon={CircleCheck} value={converted.filter((r) => r.createdOn.startsWith(month)).length} format={fmt.number} size="display3" meta={`${plural(converted.length, 'conversion')} overall`} />
        </Card>
        <Card>
          <Stat label="Win rate" icon={Percent} value={closed ? Math.round((converted.length / closed) * 100) : 0} format={(n) => `${n}%`} size="display3" meta="Converted of all closed leads" />
        </Card>
      </StatRow>
      <DataTable
        caption="Inquiries"
        noun="inquiries"
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        rowHref={(r) => `/inquiries/${r.id}`}
        filters={FILTERS}
        searchText={(r) => `${r.name} ${r.phone.replace(/\D/g, '')} ${r.interest}`}
        searchLabel="Search name, phone or interest"
        sorters={{
          name: (a, b) => a.name.localeCompare(b.name),
          interest: (a, b) => a.interest.localeCompare(b.interest),
          source: (a, b) => sourceText(a).localeCompare(sourceText(b)),
          created: (a, b) => a.createdOn.localeCompare(b.createdOn),
          followup: (a, b) => (open(a) ? a.followUpOn : '9999').localeCompare(open(b) ? b.followUpOn : '9999'),
          status: (a, b) => a.status.localeCompare(b.status),
        }}
        defaultSort={{ key: 'followup', dir: 'asc' }}
      />
    </>
  );
}
