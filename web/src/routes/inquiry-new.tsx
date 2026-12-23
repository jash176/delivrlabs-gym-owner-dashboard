import { CircleCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { toISODate } from '@shared/lib/format';

import { PageHeader, PageStack } from '@/components/layout/page-header';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MemberSelect } from '@/components/members/member-select';
import { SelectField, TextField } from '@/components/ui/inputs';
import { useFeature } from '@/features/use-feature';
import { useCreateInquiry, type InquirySource } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';

import styles from './forms.module.css';

const SOURCES = ['Walk-in', 'Instagram', 'Referral', 'Google', 'WhatsApp'].map((s) => ({ value: s, label: s }));
const INTERESTS = ['Weight loss', 'Strength', 'Yoga', 'Personal training', 'General fitness', 'Group classes'].map((s) => ({ value: s, label: s }));

const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toISODate(d);
};

/** Add a lead by hand (walk-in, call, DM). TODO: POST /inquiries. */
export function NewInquiryPage() {
  const create = useCreateInquiry();
  const fmt = useFormat();
  const referrals = useFeature('owner_referrals');
  const [referrerId, setReferrerId] = useState('');
  const [form, setForm] = useState({ name: '', phone: '', source: 'Walk-in', interest: 'General fitness', followUpOn: addDays(2) });
  const [submitted, setSubmitted] = useState(false);
  const [done, setDone] = useState<{ id: string; name: string } | null>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const errors = {
    name: form.name.trim().length < 2 ? 'Enter the lead’s name' : undefined,
    phone: form.phone.replace(/\D/g, '').length < 10 ? 'Enter a 10-digit phone number' : undefined,
    followUpOn: !form.followUpOn ? 'Pick a follow-up date' : undefined,
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (errors.name || errors.phone || errors.followUpOn || create.isPending) return;
    create.mutate(
      { name: form.name, phone: form.phone, source: (referrerId ? 'Referral' : form.source) as InquirySource, interest: form.interest, followUpOn: form.followUpOn, referrerId: referrerId || null },
      { onSuccess: ({ id }) => setDone({ id, name: form.name.trim() }) },
    );
  };

  return (
    <PageStack className="fadeIn">
      <PageHeader back={{ to: '/inquiries', label: 'Inquiries' }} description="Capture a walk-in or DM lead and schedule the first follow-up." />
      <Card className={styles.formCard}>
        {done ? (
          <div className={styles.done} role="status">
            <span className={styles.doneIcon} aria-hidden>
              <CircleCheck size={22} />
            </span>
            <p className="title2">{done.name} added</p>
            <p className="bodySm muted">They’re in your inquiries with a follow-up on {fmt.date(form.followUpOn, 'weekday')}.</p>
            <div className={styles.doneActions}>
              <ButtonLink to={`/inquiries/${done.id}`} variant="primary">
                Open inquiry
              </ButtonLink>
              <ButtonLink to="/inquiries">Back to inquiries</ButtonLink>
              <Button
                onClick={() => {
                  setForm({ name: '', phone: '', source: 'Walk-in', interest: 'General fitness', followUpOn: addDays(2) });
                  setSubmitted(false);
                  setReferrerId('');
                  setDone(null);
                }}>
                Add another
              </Button>
            </div>
          </div>
        ) : (
          <form className={styles.form} onSubmit={submit} noValidate>
            <div className={styles.row}>
              <TextField label="Name" autoComplete="off" value={form.name} onChange={(e) => set('name')(e.target.value)} error={submitted ? errors.name : undefined} />
              <TextField label="Phone" type="tel" inputMode="tel" placeholder="+91 98765 43210" value={form.phone} onChange={(e) => set('phone')(e.target.value)} error={submitted ? errors.phone : undefined} />
            </div>
            <div className={styles.row}>
              <SelectField label="Source" value={form.source} onChange={set('source')} options={SOURCES} />
              <SelectField label="Interested in" value={form.interest} onChange={set('interest')} options={INTERESTS} />
            </div>
            {referrals.enabled ? (
              <MemberSelect label="Referred by a member? (optional)" value={referrerId} onChange={setReferrerId} hint={referrerId ? 'They’ll be rewarded once this lead joins and pays.' : undefined} />
            ) : null}
            <TextField label="First follow-up" type="date" min={toISODate(new Date())} value={form.followUpOn} onChange={(e) => set('followUpOn')(e.target.value)} error={submitted ? errors.followUpOn : undefined} />
            <div className={styles.actions}>
              <ButtonLink to="/inquiries" variant="ghost">
                Cancel
              </ButtonLink>
              <Button variant="primary" type="submit">
                Add inquiry
              </Button>
            </div>
          </form>
        )}
      </Card>
    </PageStack>
  );
}
