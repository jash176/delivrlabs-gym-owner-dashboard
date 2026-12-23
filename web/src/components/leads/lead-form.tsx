import { CircleCheck, MessageCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { Monogram } from '@/components/ui/avatar';
import { Button, ButtonAnchor } from '@/components/ui/button';
import { SelectField, TextArea, TextField } from '@/components/ui/inputs';
import { INTEREST_OPTIONS, type LeadFieldKey, type LeadFormConfig } from '@/hooks/use-data';

import styles from './lead-form.module.css';

export type LeadFormValues = { name: string; phone: string } & Partial<Record<LeadFieldKey, string>>;

const opt = (v: string[]) => [{ value: '', label: 'Choose…' }, ...v.map((x) => ({ value: x, label: x }))];
const SELECTS: Partial<Record<LeadFieldKey, { value: string; label: string }[]>> = {
  gender: opt(['Female', 'Male', 'Prefer not to say']),
  interest: opt(INTEREST_OPTIONS),
  preferredTime: opt(['Early morning (6–9)', 'Late morning (9–12)', 'Afternoon (12–5)', 'Evening (5–9)']),
  heardFrom: opt(['Instagram', 'Google', 'A friend', 'Walked past', 'WhatsApp', 'Other']),
};
const LABELS: Record<LeadFieldKey, string> = {
  email: 'Email',
  age: 'Age',
  gender: 'Gender',
  interest: 'What are you interested in?',
  preferredTime: 'Best time to train',
  heardFrom: 'How did you hear about us?',
  message: 'Anything we should know?',
  referredBy: 'Referred by a member? (their name or phone)',
};

/**
 * The public lead form. Renders from the gym's config; `preview` shows it without
 * letting it submit (used in the owner's builder).
 */
export function LeadForm({
  config,
  gym,
  preview,
  pending,
  referrerName,
  onSubmit,
}: {
  config: LeadFormConfig;
  gym: { name: string; shortName: string; monogram: string; whatsapp: string };
  preview?: boolean;
  pending?: boolean;
  /** Shown when the link carries a valid member referral code. */
  referrerName?: string | null;
  onSubmit?: (v: LeadFormValues) => void;
}) {
  const [values, setValues] = useState<LeadFormValues>({ name: '', phone: '' });
  const [submitted, setSubmitted] = useState(false);
  const set = (k: keyof LeadFormValues) => (v: string) => setValues((s) => ({ ...s, [k]: v }));

  const shown = (Object.keys(config.fields) as LeadFieldKey[]).filter((k) => config.fields[k] !== 'off' && !(k === 'referredBy' && referrerName));
  const errors: Partial<Record<keyof LeadFormValues, string>> = {};
  if (values.name.trim().length < 2) errors.name = 'Please enter your name';
  if (values.phone.replace(/\D/g, '').length < 10) errors.phone = 'Please enter a 10-digit mobile number';
  for (const k of shown) {
    const v = (values[k] ?? '').trim();
    if (config.fields[k] === 'required' && !v) errors[k] = 'This is required';
  }
  if (values.email && !/^\S+@\S+\.\S+$/.test(values.email)) errors.email = 'Check the email address';
  if (values.age && !(Number(values.age) >= 10 && Number(values.age) <= 100)) errors.age = 'Enter an age between 10 and 100';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (preview) return;
    setSubmitted(true);
    if (Object.keys(errors).length) return;
    onSubmit?.(values);
  };
  const err = (k: keyof LeadFormValues) => (submitted ? errors[k] : undefined);
  const label = (k: LeadFieldKey) => `${LABELS[k]}${config.fields[k] === 'optional' ? ' (optional)' : ''}`;

  return (
    <div className={styles.card}>
      <div className={styles.brand}>
        <Monogram text={gym.monogram} size="md" />
        <span className={styles.gymName}>{gym.name}</span>
      </div>
      <div>
        <h1 className={styles.headline}>{config.headline}</h1>
        {config.intro ? (
          <p className="body muted" style={{ marginTop: 8 }}>
            {config.intro}
          </p>
        ) : null}
        {referrerName ? (
          <p className="bodySm" style={{ marginTop: 8, fontWeight: 600, color: 'var(--color-brand-text)' }}>
            {referrerName} invited you.
          </p>
        ) : null}
      </div>
      <form className={styles.form} onSubmit={submit} noValidate aria-label={preview ? 'Lead form preview' : 'Lead form'}>
        <div className={styles.row}>
          <TextField label="Your name" autoComplete="name" value={values.name} onChange={(e) => set('name')(e.target.value)} error={err('name')} disabled={preview} />
          <TextField label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" value={values.phone} onChange={(e) => set('phone')(e.target.value)} error={err('phone')} disabled={preview} />
        </div>
        {shown.map((k) =>
          SELECTS[k] ? (
            <SelectField key={k} label={label(k)} value={values[k] ?? ''} onChange={set(k)} options={SELECTS[k]!} error={err(k)} />
          ) : k === 'message' ? (
            <TextArea key={k} label={label(k)} value={values[k] ?? ''} onChange={(e) => set(k)(e.target.value)} error={err(k)} disabled={preview} />
          ) : (
            <TextField
              key={k}
              label={label(k)}
              type={k === 'email' ? 'email' : 'text'}
              inputMode={k === 'age' ? 'numeric' : undefined}
              value={values[k] ?? ''}
              onChange={(e) => set(k)(e.target.value)}
              error={err(k)}
              disabled={preview}
            />
          ),
        )}
        {/* Bots fill every field; people never see this one. */}
        <div className={styles.honeypot} aria-hidden>
          <label>
            Company
            <input tabIndex={-1} autoComplete="off" name="company" onChange={(e) => e.target.value && setValues((s) => ({ ...s, __bot: '1' }) as LeadFormValues)} />
          </label>
        </div>
        <Button variant="primary" size="lg" type="submit" block disabled={preview || pending}>
          {pending ? 'Sending…' : 'Send'}
        </Button>
        <p className={styles.small}>We’ll only use your number to contact you about {gym.shortName}.</p>
      </form>
    </div>
  );
}

export function LeadFormDone({ thanks, gym }: { thanks: string; gym: { name: string; monogram: string; whatsapp: string } }) {
  return (
    <div className={styles.card} role="status">
      <div className={styles.done}>
        <span className={styles.doneIcon} aria-hidden>
          <CircleCheck size={24} />
        </span>
        <h1 className={styles.headline}>Thank you!</h1>
        <p className="body muted">{thanks}</p>
        {gym.whatsapp ? (
          <ButtonAnchor href={`https://wa.me/${gym.whatsapp.replace(/\D/g, '')}`} icon={MessageCircle}>
            Chat with {gym.name} on WhatsApp
          </ButtonAnchor>
        ) : null}
      </div>
    </div>
  );
}
