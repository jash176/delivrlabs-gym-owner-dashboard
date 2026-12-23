import { Gift, MessageCircle, Phone, UserCheck, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';

import { PageHeader, PageStack } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { ButtonAnchor, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { SegmentedControl } from '@/components/ui/inputs';
import { Pill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { useInquiry, useMarkInquiryRead, useSetInquiryStatus, type InquiryItem, type InquiryStatus } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { followUpText, INQUIRY_STATUS, sourceText } from '@/routes/inquiries';

import styles from './member-detail.module.css';

export function InquiryDetailPage() {
  const { id = '' } = useParams();
  const q = useInquiry(id);
  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load this inquiry" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (q.status === 'loading')
    return (
      <PageStack>
        <span className="srOnly" role="status">
          Loading inquiry…
        </span>
        <Skeleton width={90} height={14} />
        <Skeleton height={110} radius="var(--radius-lg)" />
        <Skeleton height={200} radius="var(--radius-lg)" />
      </PageStack>
    );
  if (!q.data?.item)
    return (
      <Card>
        <EmptyState icon={UserX} title="Inquiry not found" action={<ButtonLink to="/inquiries">Back to inquiries</ButtonLink>} />
      </Card>
    );
  return <View item={q.data.item} />;
}

const DETAIL_LABEL: Record<string, string> = {
  email: 'Email',
  age: 'Age',
  gender: 'Gender',
  interest: 'Interested in',
  preferredTime: 'Best time',
  heardFrom: 'Heard about us from',
  message: 'Message',
  referredBy: 'Referred by',
};

const OPTIONS = (['new', 'follow_up', 'converted', 'lost'] as InquiryStatus[]).map((v) => ({ value: v, label: INQUIRY_STATUS[v].label }));

function View({ item }: { item: InquiryItem }) {
  const fmt = useFormat();
  const setStatusMutation = useSetInquiryStatus();
  const markRead = useMarkInquiryRead();
  // Opening a lead from the form clears its "New from form" marker.
  const unread = item.unread;
  const markReadMutate = markRead.mutate;
  useEffect(() => {
    if (unread) markReadMutate(item.id);
  }, [unread, item.id, markReadMutate]);
  // Show the owner's choice straight away; follow the saved value when it changes underneath.
  const [status, setLocal] = useState<InquiryStatus>(item.status);
  const [saved, setSaved] = useState<InquiryStatus>(item.status);
  if (item.status !== saved) {
    setSaved(item.status);
    setLocal(item.status);
  }
  const setStatus = (v: InquiryStatus) => {
    setLocal(v);
    setStatusMutation.mutate({ id: item.id, status: v });
  };
  const digits = item.phone.replace(/\D/g, '');
  const open = status === 'new' || status === 'follow_up';

  return (
    <PageStack className="fadeIn">
      <PageHeader back={{ to: '/inquiries', label: 'Inquiries' }} />
      <Card>
        <div className={styles.identity}>
          <div className={styles.who}>
            <Avatar name={item.name} size="xl" />
            <div className={styles.whoText}>
              <div className={styles.nameRow}>
                <h2 className="title1">{item.name}</h2>
                <Pill tone={INQUIRY_STATUS[status].tone} dot>
                  {INQUIRY_STATUS[status].label}
                </Pill>
                {item.due && open ? <Pill tone="danger">Follow-up due</Pill> : null}
              </div>
              <p className="bodySm muted">
                {item.interest} · via {sourceText(item)} · {item.phone}
              </p>
              {item.referrer ? (
                <p className="bodySm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Gift size={14} aria-hidden /> Referred by{' '}
                  <Link to={`/members/${item.referrer.memberId}`} style={{ fontWeight: 600, color: 'var(--color-brand-text)' }}>
                    {item.referrer.name}
                  </Link>
                </p>
              ) : null}
            </div>
          </div>
          <div className={styles.actions}>
            {item.status !== 'converted' ? (
              <ButtonLink to={`/members/new?fromInquiry=${item.id}`} variant="primary" icon={UserCheck}>
                Convert to member
              </ButtonLink>
            ) : null}
            <ButtonAnchor variant="secondary" href={`https://wa.me/${digits}?text=${encodeURIComponent(`Hi ${item.firstName}, thanks for your interest in ${item.interest.toLowerCase()}!`)}`} icon={MessageCircle} aria-label={`WhatsApp ${item.firstName} (opens in a new tab)`}>
              WhatsApp
            </ButtonAnchor>
            <ButtonAnchor href={`tel:+${digits}`} icon={Phone} aria-label={`Call ${item.firstName}`}>
              Call
            </ButtonAnchor>
          </div>
        </div>
      </Card>
      <Card aria-labelledby="inq-status">
        <CardHeader id="inq-status" title="Status" subtitle="Update as the conversation moves" />
        <SegmentedControl<InquiryStatus> label="Inquiry status" options={OPTIONS} value={status} onChange={setStatus} />
        <dl className={styles.facts} style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          <div>
            <dt>Enquired</dt>
            <dd>{fmt.date(item.createdOn)}</dd>
          </div>
          <div>
            <dt>Next follow-up</dt>
            <dd>{open ? fmt.date(item.followUpOn) : '—'}</dd>
          </div>
          <div>
            <dt>Timing</dt>
            <dd>{open ? followUpText(item) : 'Closed'}</dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd>{item.source}</dd>
          </div>
        </dl>
      </Card>
      {item.duplicateOf ? (
        <Card role="note" aria-labelledby="inq-dup">
          <CardHeader
            id="inq-dup"
            title="Possible duplicate"
            subtitle={item.duplicateOf.kind === 'member' ? 'This mobile number belongs to an existing member.' : 'There’s already an open inquiry with this mobile number.'}
          />
          <Link
            to={item.duplicateOf.kind === 'member' ? `/members/${item.duplicateOf.id}` : `/inquiries/${item.duplicateOf.id}`}
            className="label"
            style={{ color: 'var(--color-brand-text)' }}>
            Open {item.duplicateOf.name}
          </Link>
        </Card>
      ) : null}
      {Object.keys(item.details).length ? (
        <Card aria-labelledby="inq-answers">
          <CardHeader id="inq-answers" title="Answers from the form" />
          <dl className={styles.facts}>
            {Object.entries(item.details).map(([k, v]) => (
              <div key={k} style={k === 'message' ? { gridColumn: '1 / -1' } : undefined}>
                <dt>{DETAIL_LABEL[k] ?? k}</dt>
                <dd style={{ whiteSpace: 'pre-wrap' }}>{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ) : null}
    </PageStack>
  );
}
