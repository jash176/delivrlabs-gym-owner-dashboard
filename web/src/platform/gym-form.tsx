/**
 * The gym form: identity, branding (with a live preview built by the same buildTheme() the app
 * uses), contact, plan and features, membership plans, receipts, owner and subscription.
 * Used to create a gym and to edit one.
 */
import { Check, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';

import type { ColorMode, DisplayFont, GymConfig } from '@shared/config/gym-config.types';
import { buildTheme, pickOn } from '@shared/theme/build-theme';
import { contrastRatio } from '@shared/theme/color';

import { gymAddress } from '@/app/resolve-gym';
import { themeToCssVars } from '@/app/theme-vars';
import { FeatureOverridesEditor } from '@/components/features/feature-overrides';
import { Button, IconButton } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Checkbox, SegmentedControl, SelectField, TextField } from '@/components/ui/inputs';
import { addDaysISO, todayISO } from '@/lib/dates';
import { MEMBERSHIP_PLANS } from '@shared/services/mock/db';

import { slugAvailable, type GymDraft, type PlanDraft } from './platform-api';
import styles from './platform.module.css';

const FONTS: { value: DisplayFont; label: string }[] = [
  { value: 'system', label: 'System (clean sans)' },
  { value: 'space-grotesk', label: 'Space Grotesk (modern)' },
  { value: 'archivo-black', label: 'Archivo Black (bold)' },
  { value: 'fraunces', label: 'Fraunces (serif, calm)' },
];
const MODES: { value: ColorMode; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];
const RADII = [
  { value: '4', label: 'Sharp' },
  { value: '8', label: 'Crisp' },
  { value: '12', label: 'Soft' },
  { value: '18', label: 'Round' },
];
const TIMEZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London'].map((t) => ({ value: t, label: t }));
const LOCALES = [
  { value: 'en-IN', label: 'English (India)' },
  { value: 'hi-IN', label: 'Hindi (India)' },
];

const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const RESERVED = ['admin', 'www', 'api', 'app', 'platform'];
const HEX = /^#[0-9a-f]{6}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 40);

const monogramFor = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'G';

const nextYear = (iso: string) => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`;

export function emptyDraft(): GymDraft {
  const today = todayISO();
  return {
    name: '',
    shortName: '',
    slug: '',
    monogram: '',
    primaryColor: '#3B5BDB',
    accentColor: '#868E96',
    mode: 'system',
    displayFont: 'system',
    radius: 12,
    tagline: '',
    contact: { phone: '', whatsapp: '', email: '', address: '', instagram: '' },
    locale: 'en-IN',
    timezone: 'Asia/Kolkata',
    plan: 'STARTER',
    featureOverrides: {},
    plans: Object.values(MEMBERSHIP_PLANS).map((p) => ({ name: p.name, months: p.months, price: p.price })),
    receiptPrefix: '',
    gstEnabled: false,
    subscriptionStartedOn: today,
    subscriptionEndsOn: nextYear(today),
  };
}

type Owner = { name: string; email: string };

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <Card aria-labelledby={id}>
      <CardHeader id={id} title={title} subtitle={description} />
      <div className={styles.section}>{children}</div>
    </Card>
  );
}

/** The app's theme for this draft, as CSS variables scoped to the preview. */
function Preview({ draft }: { draft: GymDraft }) {
  const config: GymConfig = useMemo(
    () => ({
      id: 'preview',
      name: draft.name || 'Your gym',
      shortName: draft.shortName || draft.name || 'Gym',
      logo: { monogram: draft.monogram || monogramFor(draft.name) },
      colors: { primary: HEX.test(draft.primaryColor) ? draft.primaryColor : '#3B5BDB', accent: HEX.test(draft.accentColor) ? draft.accentColor : '#868E96' },
      mode: draft.mode,
      currency: 'INR',
      locale: draft.locale,
      timezone: draft.timezone,
      contact: draft.contact,
      plan: draft.plan,
      featureOverrides: draft.featureOverrides,
      typography: { display: draft.displayFont },
      shape: { radius: draft.radius },
      tagline: draft.tagline,
    }),
    [draft],
  );
  // "System" previews either scheme on demand; a fixed mode previews itself.
  const [systemScheme, setScheme] = useState<'light' | 'dark'>('light');
  const scheme = draft.mode === 'system' ? systemScheme : draft.mode;
  const theme = useMemo(() => buildTheme(config, scheme), [config, scheme]);
  const vars = themeToCssVars(theme, draft.displayFont) as CSSProperties;

  const primary = config.colors.primary;
  const warnings = [
    !pickOn(primary).ok ? 'Button text on this colour doesn’t reach 4.5:1; the app darkens or lightens the fill to keep it readable.' : null,
    contrastRatio(primary, theme.colors.surface) < 3 ? `Low contrast on ${scheme} surfaces: charts use an adjusted shade of this colour.` : null,
  ].filter(Boolean) as string[];

  return (
    <Card aria-labelledby="gym-preview">
      <CardHeader
        id="gym-preview"
        title="Preview"
        subtitle="How the dashboard will look"
        actions={
          draft.mode === 'system' ? (
            <SegmentedControl<'light' | 'dark'>
              label="Preview scheme"
              size="sm"
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
              value={scheme}
              onChange={setScheme}
            />
          ) : undefined
        }
      />
      <div className={styles.preview} style={vars}>
        <div className={styles.previewBar}>
          <span className={styles.previewMark}>{config.logo.monogram}</span>
          <div>
            <p className={styles.previewName}>{config.shortName}</p>
            {config.tagline ? <p className="labelSm muted">{config.tagline}</p> : null}
          </div>
        </div>
        <div className={styles.previewBody}>
          <div className={styles.previewCard}>
            <p className="labelSm muted">Collected this month</p>
            <p className={styles.previewStat}>₹1,84,500</p>
            <div className={styles.previewBarTrack}>
              <div className={styles.previewBarFill} />
            </div>
          </div>
          <div className={styles.previewButtons}>
            <Button variant="primary" size="sm" tabIndex={-1}>
              Take payment
            </Button>
            <Button size="sm" tabIndex={-1}>
              Check in
            </Button>
          </div>
        </div>
      </div>
      {warnings.map((w) => (
        <p key={w} className={styles.warn} style={{ marginTop: 10 }}>
          {w}
        </p>
      ))}
    </Card>
  );
}

export function GymForm({
  initial,
  mode,
  busy,
  error,
  submitLabel,
  onSubmit,
  aside,
}: {
  initial: GymDraft;
  mode: 'new' | 'edit';
  busy: boolean;
  error: string | null;
  submitLabel: string;
  onSubmit: (draft: GymDraft, owner: Owner) => void;
  /** Extra cards under the preview (gym detail actions). */
  aside?: ReactNode;
}) {
  const [d, setD] = useState<GymDraft>(initial);
  const [owner, setOwner] = useState<Owner>({ name: '', email: '' });
  const [touched, setTouched] = useState({ slug: mode === 'edit', monogram: mode === 'edit', shortName: mode === 'edit', prefix: mode === 'edit' });
  const [submitted, setSubmitted] = useState(false);
  const [slugCheck, setSlugCheck] = useState<{ slug: string; free: boolean } | null>(null);
  const set = <K extends keyof GymDraft>(k: K, v: GymDraft[K]) => setD((s) => ({ ...s, [k]: v }));
  const setContact = (k: keyof GymDraft['contact'], v: string) => setD((s) => ({ ...s, contact: { ...s.contact, [k]: v } }));

  // Name drives short name, slug, monogram and receipt prefix until each is edited by hand.
  const onName = (name: string) =>
    setD((s) => {
      const mono = monogramFor(name);
      return {
        ...s,
        name,
        shortName: touched.shortName ? s.shortName : name.replace(/\b(fitness|gym|studio|athletics|club)\b/gi, '').trim() || name,
        slug: touched.slug ? s.slug : slugify(name),
        monogram: touched.monogram ? s.monogram : mono,
        receiptPrefix: touched.prefix ? s.receiptPrefix : mono,
      };
    });

  const slugFormatOk = SLUG.test(d.slug) && !RESERVED.includes(d.slug);
  const checkSlug = mode === 'new' && slugFormatOk;
  const slugState: 'idle' | 'checking' | 'free' | 'taken' = !checkSlug ? 'idle' : slugCheck?.slug !== d.slug ? 'checking' : slugCheck.free ? 'free' : 'taken';
  useEffect(() => {
    if (!checkSlug) return;
    let live = true;
    const slug = d.slug;
    const t = setTimeout(() => {
      void slugAvailable(slug)
        .then((free) => live && setSlugCheck({ slug, free }))
        // Can't check right now: let the server decide on save.
        .catch(() => live && setSlugCheck({ slug, free: true }));
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [d.slug, checkSlug]);

  const planErrors = d.plans.map((p) => (!p.name.trim() ? 'Name the plan' : !(p.months >= 1 && p.months <= 36) ? '1–36 months' : !(p.price >= 0) ? 'Enter a price' : null));
  const errors = {
    name: d.name.trim().length < 2 ? 'Enter the gym’s name' : undefined,
    shortName: !d.shortName.trim() ? 'Enter a short name' : undefined,
    slug: !slugFormatOk ? '3–40 lowercase letters, numbers or hyphens' : slugState === 'taken' ? 'This address is taken' : undefined,
    monogram: !/^[A-Za-z0-9]{1,3}$/.test(d.monogram.trim()) ? '1–3 letters' : undefined,
    primaryColor: !HEX.test(d.primaryColor) ? 'Use a hex colour like #3B5BDB' : undefined,
    receiptPrefix: !/^[A-Z0-9]{1,6}$/i.test(d.receiptPrefix.trim()) ? '1–6 letters or numbers' : undefined,
    plans: d.plans.length === 0 ? 'Add at least one plan' : planErrors.some(Boolean) ? 'Check the plans' : undefined,
    ownerName: mode === 'new' && !owner.name.trim() ? 'Enter the owner’s name' : undefined,
    ownerEmail: mode === 'new' && !EMAIL.test(owner.email.trim()) ? 'Enter the owner’s email' : undefined,
    subscription: d.subscriptionEndsOn && d.subscriptionStartedOn && d.subscriptionEndsOn < d.subscriptionStartedOn ? 'Ends before it starts' : undefined,
  };
  const show = (k: keyof typeof errors) => (submitted ? errors[k] : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || slugState === 'checking' || busy) return;
    onSubmit(d, owner);
  };

  const updatePlan = (i: number, patch: Partial<PlanDraft>) => set('plans', d.plans.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  return (
    <form onSubmit={submit} noValidate className={styles.layout}>
      <div className={styles.sections}>
        <Section id="sec-identity" title="1. Identity" description="Name, web address and mark.">
          <TextField label="Gym name" value={d.name} onChange={(e) => onName(e.target.value)} error={show('name')} placeholder="e.g. Test Gym Fitness" autoFocus={mode === 'new'} />
          <div className={styles.grid2}>
            <TextField
              label="Short name"
              hint="Sidebar, receipts and messages"
              value={d.shortName}
              onChange={(e) => {
                setTouched((t) => ({ ...t, shortName: true }));
                set('shortName', e.target.value);
              }}
              error={show('shortName')}
            />
            <TextField
              label="Monogram"
              hint="1–3 letters, shown when there’s no logo"
              value={d.monogram}
              maxLength={3}
              onChange={(e) => {
                setTouched((t) => ({ ...t, monogram: true }));
                set('monogram', e.target.value.toUpperCase());
              }}
              error={show('monogram')}
            />
          </div>
          <TextField
            label="Web address"
            value={d.slug}
            disabled={mode === 'edit'}
            onChange={(e) => {
              setTouched((t) => ({ ...t, slug: true }));
              set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
            }}
            error={show('slug') ?? (slugState === 'taken' ? 'This address is taken' : undefined)}
            hint={
              <>
                <span className={styles.address}>{gymAddress(d.slug || 'yourgym')}</span>
                {mode === 'edit' ? ' · can’t be changed (links and invites use it)' : slugState === 'checking' ? ' · checking…' : slugState === 'free' ? ' · available' : ''}
              </>
            }
          />
          <TextField label="Tagline" hint="Optional, shown on the login page and empty states" value={d.tagline} onChange={(e) => set('tagline', e.target.value)} />
        </Section>

        <Section id="sec-brand" title="2. Branding" description="The dashboard, login page, lead form and receipts all use these.">
          <div className={styles.grid2}>
            <div className={styles.colorRow}>
              <input type="color" className={styles.colorInput} aria-label="Pick primary colour" value={HEX.test(d.primaryColor) ? d.primaryColor : '#3B5BDB'} onChange={(e) => set('primaryColor', e.target.value.toUpperCase())} />
              <TextField label="Primary colour" value={d.primaryColor} onChange={(e) => set('primaryColor', e.target.value)} error={show('primaryColor')} className={styles.grow} />
            </div>
            <div className={styles.colorRow}>
              <input type="color" className={styles.colorInput} aria-label="Pick accent colour" value={HEX.test(d.accentColor) ? d.accentColor : '#868E96'} onChange={(e) => set('accentColor', e.target.value.toUpperCase())} />
              <TextField label="Accent colour" value={d.accentColor} onChange={(e) => set('accentColor', e.target.value)} className={styles.grow} />
            </div>
          </div>
          <SegmentedControl<ColorMode> label="Colour mode" block options={MODES} value={d.mode} onChange={(v) => set('mode', v)} />
          <div className={styles.grid2}>
            <SelectField label="Display font" value={d.displayFont} onChange={(v) => set('displayFont', v as DisplayFont)} options={FONTS} />
            <SelectField label="Corner radius" value={String(d.radius)} onChange={(v) => set('radius', Number(v))} options={RADII.some((r) => r.value === String(d.radius)) ? RADII : [...RADII, { value: String(d.radius), label: `${d.radius}px` }]} />
          </div>
        </Section>

        <Section id="sec-contact" title="3. Contact and region" description="Printed on receipts and shown on the lead form.">
          <div className={styles.grid2}>
            <TextField label="Phone" inputMode="tel" value={d.contact.phone} onChange={(e) => setContact('phone', e.target.value)} />
            <TextField label="WhatsApp" inputMode="tel" value={d.contact.whatsapp} onChange={(e) => setContact('whatsapp', e.target.value)} hint={d.contact.phone && !d.contact.whatsapp ? 'Leave empty to use the phone number' : undefined} />
            <TextField label="Email" type="email" value={d.contact.email} onChange={(e) => setContact('email', e.target.value)} />
            <TextField label="Instagram" value={d.contact.instagram} onChange={(e) => setContact('instagram', e.target.value)} placeholder="@handle" />
          </div>
          <TextField label="Address" value={d.contact.address} onChange={(e) => setContact('address', e.target.value)} />
          <div className={styles.grid2}>
            <SelectField label="Language and number format" value={d.locale} onChange={(v) => set('locale', v)} options={LOCALES} />
            <SelectField label="Timezone" value={d.timezone} onChange={(v) => set('timezone', v)} options={TIMEZONES} />
          </div>
        </Section>

        <Section id="sec-plan" title="4. Plan and features" description="Overrides win over the plan in both directions.">
          <SegmentedControl<'STARTER' | 'PRO'>
            label="Plan"
            block
            options={[
              { value: 'STARTER', label: 'Starter' },
              { value: 'PRO', label: 'Pro' },
            ]}
            value={d.plan}
            onChange={(v) => set('plan', v)}
          />
          <FeatureOverridesEditor plan={d.plan} overrides={d.featureOverrides} onChange={(v) => set('featureOverrides', v)} />
        </Section>

        <Section id="sec-memberships" title="5. Membership plans" description="What members can buy. Each month counts as 30 days.">
          {d.plans.map((p, i) => (
            <div key={p.id ?? `new-${i}`} className={styles.planRow}>
              <TextField label="Name" value={p.name} onChange={(e) => updatePlan(i, { name: e.target.value })} error={submitted && planErrors[i] === 'Name the plan' ? planErrors[i]! : undefined} />
              <TextField label="Months" inputMode="numeric" value={String(p.months || '')} onChange={(e) => updatePlan(i, { months: Number(e.target.value.replace(/\D/g, '')) })} error={submitted && planErrors[i] === '1–36 months' ? planErrors[i]! : undefined} />
              <TextField label="Price (₹)" inputMode="numeric" value={String(p.price)} onChange={(e) => updatePlan(i, { price: Number(e.target.value.replace(/\D/g, '')) })} />
              <IconButton icon={Trash2} label={`Remove ${p.name || 'plan'}`} onClick={() => set('plans', d.plans.filter((_, j) => j !== i))} disabled={d.plans.length <= 1} />
            </div>
          ))}
          {show('plans') ? <p className={styles.formError}>{show('plans')}</p> : null}
          <div>
            <Button size="sm" icon={Plus} onClick={() => set('plans', [...d.plans, { name: '', months: 1, price: 0 }])}>
              Add plan
            </Button>
          </div>
          {mode === 'edit' ? <p className="labelSm muted">Removing a plan stops new sales; members already on it keep it until they renew.</p> : null}
        </Section>

        <Section id="sec-receipts" title="6. Receipts">
          <div className={styles.grid2}>
            <TextField
              label="Receipt prefix"
              hint={`Numbers look like ${(d.receiptPrefix || 'XX').toUpperCase()}/26-27/0001`}
              value={d.receiptPrefix}
              maxLength={6}
              onChange={(e) => {
                setTouched((t) => ({ ...t, prefix: true }));
                set('receiptPrefix', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
              }}
              error={show('receiptPrefix')}
            />
            <div style={{ alignSelf: 'center' }}>
              <Checkbox label="GST on receipts" description="Off for most gyms under the threshold." checked={d.gstEnabled} onChange={(v) => set('gstEnabled', v)} />
            </div>
          </div>
        </Section>

        {mode === 'new' ? (
          <Section id="sec-owner" title="7. Owner" description="They get an email to set a password, then land on their dashboard.">
            <div className={styles.grid2}>
              <TextField label="Owner’s name" value={owner.name} onChange={(e) => setOwner((o) => ({ ...o, name: e.target.value }))} error={show('ownerName')} />
              <TextField label="Owner’s email" type="email" value={owner.email} onChange={(e) => setOwner((o) => ({ ...o, email: e.target.value }))} error={show('ownerEmail')} />
            </div>
          </Section>
        ) : null}

        <Section id="sec-sub" title={mode === 'new' ? '8. Subscription' : '7. Subscription'} description="₹5,000 per year, billed outside the app for now.">
          <div className={styles.grid2}>
            <TextField
              label="Starts"
              type="date"
              value={d.subscriptionStartedOn}
              onChange={(e) => {
                const v = e.target.value;
                setD((s) => ({ ...s, subscriptionStartedOn: v, subscriptionEndsOn: mode === 'new' && v ? nextYear(v) : s.subscriptionEndsOn }));
              }}
            />
            <TextField label="Ends" type="date" min={d.subscriptionStartedOn ? addDaysISO(d.subscriptionStartedOn, 1) : undefined} value={d.subscriptionEndsOn} onChange={(e) => set('subscriptionEndsOn', e.target.value)} error={show('subscription')} />
          </div>
        </Section>

        {error ? (
          <p className={styles.formError} role="alert">
            {error}
          </p>
        ) : null}
        {submitted && Object.values(errors).some(Boolean) ? (
          <p className={styles.formError} role="alert">
            Fix the highlighted fields above.
          </p>
        ) : null}
        <div className={styles.formActions}>
          <Button type="submit" variant="primary" icon={Check} disabled={busy}>
            {busy ? 'Saving…' : submitLabel}
          </Button>
        </div>
      </div>
      <aside className={styles.aside}>
        <Preview draft={d} />
        {aside}
      </aside>
    </form>
  );
}
