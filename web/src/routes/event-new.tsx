import { CircleCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { toISODate } from '@shared/lib/format';

import { PageHeader, PageStack } from '@/components/layout/page-header';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SelectField, TextField } from '@/components/ui/inputs';
import { useCreateEvent, type NewEventInput } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';

import styles from './forms.module.css';

const KINDS = [
  { value: 'class', label: 'Class' },
  { value: 'workshop', label: 'Workshop' },
  { value: 'challenge', label: 'Challenge' },
  { value: 'social', label: 'Social' },
];
const DURATIONS = [30, 45, 60, 90, 120].map((m) => ({ value: String(m), label: `${m} minutes` }));

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toISODate(d);
};
const initial = () => ({ title: '', kind: 'class', date: tomorrow(), time: '07:00', duration: '60', capacity: '30', host: '', location: 'Main floor' });

/** Schedule an event; it appears in Events and on the dashboard. */
export function NewEventPage() {
  const fmt = useFormat();
  const create = useCreateEvent();
  const [form, setForm] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [done, setDone] = useState<{ title: string; when: string } | null>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const capacity = Number(form.capacity);
  const errors = {
    title: form.title.trim().length < 3 ? 'Give the event a name (3+ characters)' : undefined,
    date: !form.date ? 'Pick a date' : form.date < toISODate(new Date()) ? 'The date can’t be in the past' : undefined,
    time: !form.time ? 'Pick a start time' : undefined,
    capacity: !(capacity >= 1 && capacity <= 500) ? 'Enter a capacity from 1 to 500' : undefined,
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || create.isPending) return;
    const [hour, minute] = form.time.split(':').map(Number);
    create.mutate(
      {
        title: form.title.trim(),
        kind: form.kind as NewEventInput['kind'],
        date: form.date,
        startHour: hour,
        startMinute: minute,
        durationMins: Number(form.duration),
        capacity,
        host: form.host.trim(),
        location: form.location.trim(),
      },
      { onSuccess: () => setDone({ title: form.title.trim(), when: `${fmt.date(form.date, 'weekday')} at ${form.time}` }) },
    );
  };

  return (
    <PageStack className="fadeIn">
      <PageHeader back={{ to: '/events', label: 'Events' }} description="Set it up once; members can book from the app." />
      <Card className={styles.formCard}>
        {done ? (
          <div className={styles.done} role="status">
            <span className={styles.doneIcon} aria-hidden>
              <CircleCheck size={22} />
            </span>
            <p className="title2">{done.title} scheduled</p>
            <p className="bodySm muted">{done.when}. It’s on the Events page now.</p>
            <div className={styles.doneActions}>
              <ButtonLink to="/events" variant="primary">
                Back to events
              </ButtonLink>
              <Button
                onClick={() => {
                  setForm(initial());
                  setSubmitted(false);
                  setDone(null);
                }}>
                Add another
              </Button>
            </div>
          </div>
        ) : (
          <form className={styles.form} onSubmit={submit} noValidate>
            <TextField label="Event name" value={form.title} onChange={(e) => set('title')(e.target.value)} error={submitted ? errors.title : undefined} />
            <div className={styles.row}>
              <SelectField label="Type" value={form.kind} onChange={set('kind')} options={KINDS} />
              <TextField label="Host" placeholder="Coach’s name" value={form.host} onChange={(e) => set('host')(e.target.value)} />
            </div>
            <div className={styles.row}>
              <TextField label="Date" type="date" min={toISODate(new Date())} value={form.date} onChange={(e) => set('date')(e.target.value)} error={submitted ? errors.date : undefined} />
              <TextField label="Start time" type="time" value={form.time} onChange={(e) => set('time')(e.target.value)} error={submitted ? errors.time : undefined} />
            </div>
            <div className={styles.row}>
              <SelectField label="Duration" value={form.duration} onChange={set('duration')} options={DURATIONS} />
              <TextField label="Capacity" inputMode="numeric" value={form.capacity} onChange={(e) => set('capacity')(e.target.value.replace(/\D/g, ''))} error={submitted ? errors.capacity : undefined} />
            </div>
            <TextField label="Location" value={form.location} onChange={(e) => set('location')(e.target.value)} />
            {create.isError ? (
              <p role="alert" className="bodySm" style={{ color: 'var(--status-danger-fg)' }}>
                {create.error instanceof Error ? create.error.message : 'Couldn’t save the event.'}
              </p>
            ) : null}
            <div className={styles.actions}>
              <ButtonLink to="/events" variant="ghost">
                Cancel
              </ButtonLink>
              <Button variant="primary" type="submit" disabled={create.isPending}>
                {create.isPending ? 'Scheduling…' : 'Schedule event'}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </PageStack>
  );
}
