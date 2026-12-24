import { SearchX } from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';

import { useGym, useGymId } from '@/app/config-context';
import { subdomainFor } from '@/app/resolve-gym';
import { LeadForm, LeadFormDone, type LeadFormValues } from '@/components/leads/lead-form';
import { EmptyState } from '@/components/ui/empty-state';
import { useFeature } from '@/features/use-feature';
import { Skeleton } from '@/components/ui/skeleton';
import { CHANNELS, useLeadForm, useRecordLeadView, useReferrerName, useSubmitLead, type Channel, type LeadFieldKey } from '@/hooks/use-data';

import styles from './public.module.css';

/**
 * The public lead form people open from a shared link: /join/<gym>?src=instagram&ref=CODE.
 * No admin chrome, no login. Each submission becomes an inquiry.
 */
export function PublicLeadFormPage() {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  const gymId = useGymId();
  const gym = useGym();
  const form = useLeadForm();
  const submit = useSubmitLead();
  const [done, setDone] = useState(false);
  const inquiries = useFeature('owner_inquiries');
  const src = params.get('src');
  const channel: Channel | null = (CHANNELS as readonly string[]).includes(src ?? '') ? (src as Channel) : null;
  useRecordLeadView(channel);
  const refCode = params.get('ref')?.toUpperCase() ?? null;
  const referrer = useReferrerName(refCode);
  const brand = { name: gym.name, shortName: gym.shortName, monogram: gym.logo.monogram, whatsapp: gym.contact.whatsapp };

  // The form belongs to the Inquiries feature: off (or not in the plan) means the link is closed.
  if ((slug.toLowerCase() !== subdomainFor(gymId) && slug !== gymId) || !inquiries.enabled)
    return (
      <main className={styles.page}>
        <div className={styles.card}>
          <EmptyState icon={SearchX} title="This form isn’t available" description="The link may be wrong or the gym has turned it off." />
        </div>
      </main>
    );

  const onSubmit = (v: LeadFormValues) => {
    // Honeypot tripped: look successful, store nothing.
    if ((v as Record<string, string>).__bot) return setDone(true);
    const { name, phone, ...rest } = v;
    const values = Object.fromEntries(Object.entries(rest).filter(([k, x]) => k !== '__bot' && x)) as Partial<Record<LeadFieldKey, string>>;
    submit.mutate({ name, phone, channel, refCode, values }, { onSuccess: () => setDone(true) });
  };

  return (
    <main className={styles.page}>
      {!form.data ? (
        <Skeleton height={560} radius="var(--radius-lg)" style={{ maxWidth: 520, width: '100%' }} />
      ) : done ? (
        <LeadFormDone thanks={form.data.thanks} gym={brand} />
      ) : (
        <LeadForm config={form.data} gym={brand} pending={submit.isPending} onSubmit={onSubmit} referrerName={referrer.data ?? null} />
      )}
      {submit.isError ? (
        <p role="alert" className="bodySm" style={{ color: 'var(--status-danger-fg)' }}>
          Couldn’t send. Please try again.
        </p>
      ) : null}
    </main>
  );
}
