import { AtSign, Info, Mail, MapPin, MessageCircle, Phone, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useGym } from '@/app/config-context';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { Monogram } from '@/components/ui/avatar';
import { Card, CardHeader } from '@/components/ui/card';
import { PlanSummary } from '@/features/plan-summary';
import { useInviteFrontDesk, useOwnerProfile, useReceiptSettings, useStaff } from '@/hooks/use-data';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/inputs';
import { useTheme } from '@/app/theme-provider';

import styles from './settings.module.css';

const FONT_NAME = { 'archivo-black': 'Archivo Black', fraunces: 'Fraunces', 'space-grotesk': 'Space Grotesk', system: 'System' } as const;
const MODE_NAME = { light: 'Light', dark: 'Dark', system: 'Follows device' } as const;

/** Gym profile, brand and plan, all read-only: the gym's configuration comes from the backend. */
export function SettingsPage() {
  const gym = useGym();
  const owner = useOwnerProfile();
  const theme = useTheme();
  const c = gym.contact;
  const receipts = useReceiptSettings();

  return (
    <PageStack className="fadeIn">
      <PageHeader description="How your gym appears to members, and what your plan includes." />
      <div className={styles.sections}>
        <div className={styles.stack}>
          <Card aria-labelledby="set-profile">
            <CardHeader id="set-profile" title="Gym profile" />
            <div className={styles.identity}>
              <Monogram text={gym.logo.monogram} size="xl" />
              <div>
                <p className="title1">{gym.name}</p>
                {gym.tagline ? <p className="bodySm muted">{gym.tagline}</p> : null}
              </div>
            </div>
            <dl className={styles.facts}>
              <Fact icon={Phone} label="Phone" value={c.phone} />
              <Fact icon={MessageCircle} label="WhatsApp" value={c.whatsapp} />
              <Fact icon={Mail} label="Email" value={c.email} />
              <Fact icon={AtSign} label="Instagram" value={c.instagram} />
              <Fact icon={MapPin} label="Address" value={c.address} wide />
            </dl>
            <p className={styles.note}>
              <Info size={14} aria-hidden style={{ marginTop: 2 }} />
              Profile details are managed by your account manager. Contact support to change them.
            </p>
          </Card>
          <Card aria-labelledby="set-receipts">
            <CardHeader id="set-receipts" title="Receipts" subtitle="Every payment gets a numbered receipt" />
            <dl className={styles.facts}>
              <Fact label="Number format" value={receipts.data ? `${receipts.data.receiptPrefix}/financial year/0001` : '…'} />
              <Fact label="Next number" value={receipts.data?.nextNumber ?? '…'} />
              <Fact label="GST invoices" value={receipts.data ? (receipts.data.gstEnabled ? 'On' : 'Off · simple receipts') : '…'} />
              <Fact label="Numbering resets" value="Every 1 April" />
            </dl>
          </Card>
          <Card aria-labelledby="set-owner">
            <CardHeader id="set-owner" title="Your account" />
            <dl className={styles.facts}>
              <Fact label="Name" value={owner.name} />
              <Fact label="Role" value="Owner" />
              <Fact label="Email" value={owner.email} wide />
            </dl>
          </Card>
          <StaffCard />
        </div>
        <div className={styles.stack}>
          <Card aria-labelledby="set-plan">
            <CardHeader id="set-plan" title="Plan and features" />
            <PlanSummary />
          </Card>
          <Card aria-labelledby="set-brand">
            <CardHeader id="set-brand" title="Branding" subtitle="Used across this admin and your members’ app" />
            <div className={styles.swatches}>
              <Swatch label="Primary" hex={gym.colors.primary} />
              <Swatch label="Accent" hex={gym.colors.accent} />
            </div>
            <dl className={styles.facts}>
              <Fact label="Heading font" value={FONT_NAME[gym.typography.display]} />
              <Fact label="Corner radius" value={`${gym.shape.radius}px`} />
              <Fact label="Colour mode" value={MODE_NAME[gym.mode]} />
              <Fact label="Showing now" value={theme.scheme === 'dark' ? 'Dark' : 'Light'} />
              <Fact label="Currency" value={`${gym.currency} · ${gym.locale}`} />
              <Fact label="Time zone" value={gym.timezone} />
            </dl>
          </Card>
        </div>
      </div>
    </PageStack>
  );
}

/** Owner adds front-desk staff: they get an email to set a password, then see members, payments and check-ins. */
function StaffCard() {
  const staff = useStaff();
  const invite = useInviteFrontDesk();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) || invite.isPending) return;
    invite.mutate(
      { name, email },
      {
        onSuccess: () => {
          setSent(email.trim());
          setName('');
          setEmail('');
        },
      },
    );
  };
  return (
    <Card aria-labelledby="set-staff">
      <CardHeader id="set-staff" title="Staff" subtitle="Front desk can take payments and check members in; they can’t open settings or revenue analytics." />
      <dl className={styles.facts}>
        {(staff.data ?? []).map((s) => (
          <Fact key={s.userId} label={s.role === 'owner' ? 'Owner' : 'Front desk'} value={s.name ? `${s.name} · ${s.email}` : s.email} wide />
        ))}
      </dl>
      <form onSubmit={submit} noValidate style={{ display: 'grid', gap: 10, marginTop: 14 }}>
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {invite.isError ? (
          <p role="alert" className="bodySm" style={{ color: 'var(--status-danger-fg)' }}>
            {invite.error instanceof Error ? invite.error.message : 'Couldn’t send the invite.'}
          </p>
        ) : null}
        {sent ? (
          <p role="status" className="bodySm muted">
            Invite sent to {sent}.
          </p>
        ) : null}
        <div>
          <Button type="submit" icon={UserPlus} disabled={invite.isPending || !email.includes('@')}>
            {invite.isPending ? 'Sending…' : 'Add front-desk staff'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function Fact({ label, value, wide, icon: Icon }: { label: string; value: string; wide?: boolean; icon?: typeof Phone }) {
  return (
    <div className={wide ? styles.wide : undefined}>
      <dt>
        {Icon ? <Icon size={12} aria-hidden style={{ marginRight: 4, verticalAlign: '-1px' }} /> : null}
        {label}
      </dt>
      <dd>{value || '—'}</dd>
    </div>
  );
}

function Swatch({ label, hex }: { label: string; hex: string }) {
  return (
    <div className={styles.swatch}>
      <span className={styles.chip} style={{ background: hex }} aria-hidden />
      <span>
        <span className="label" style={{ display: 'block' }}>
          {label}
        </span>
        <span className="labelSm muted tabular" style={{ fontWeight: 500 }}>
          {hex.toUpperCase()}
        </span>
      </span>
    </div>
  );
}
