import { Check, Copy, Download, ExternalLink, MessageCircle } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

import { useGym, useGymId } from '@/app/config-context';
import { subdomainFor } from '@/app/resolve-gym';
import { Button, ButtonAnchor } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { SegmentedControl, TextArea, TextField } from '@/components/ui/inputs';
import { Skeleton } from '@/components/ui/skeleton';
import { CHANNELS, LEAD_FIELDS, useLeadForm, useLeadStats, useSaveLeadForm, type FieldState, type LeadFormConfig } from '@/hooks/use-data';

import { LeadForm } from './lead-form';
import styles from './lead-form-builder.module.css';

const STATE_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'optional', label: 'Optional' },
  { value: 'required', label: 'Required' },
] as const;

const CHANNEL_LABEL: Record<string, string> = { instagram: 'Instagram bio', whatsapp: 'WhatsApp', google: 'Google profile', poster: 'Poster / QR', direct: 'Direct link' };

/** Public link for a gym's lead form, optionally tagged with a channel. */
export function leadFormUrl(gymSlug: string, channel?: string, ref?: string) {
  const u = new URL(`/join/${gymSlug}`, window.location.origin);
  if (channel) u.searchParams.set('src', channel);
  if (ref) u.searchParams.set('ref', ref);
  return u.toString();
}

/** Copy text, falling back to a hidden textarea where the clipboard API is unavailable. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function CopyButton({ text, label = 'Copy link', size }: { text: string; label?: string; size?: 'sm' | 'md' }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size={size}
      icon={copied ? Check : Copy}
      onClick={async () => {
        if (await copyText(text)) {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        }
      }}>
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </Button>
  );
}

/** The owner's side of the lead form: what it asks, where to share it, and how it's doing. */
export function LeadFormBuilder() {
  const q = useLeadForm();
  if (q.status === 'error') return <ErrorState title="Couldn’t load the lead form" error={q.error} onRetry={q.retry} />;
  if (!q.data)
    return (
      <div className={styles.layout} aria-busy="true">
        <Skeleton height={520} radius="var(--radius-lg)" />
        <Skeleton height={520} radius="var(--radius-lg)" />
      </div>
    );
  return <Builder saved={q.data} />;
}

function Builder({ saved }: { saved: LeadFormConfig }) {
  const gym = useGym();
  const gymId = useGymId();
  const save = useSaveLeadForm();
  const [draft, setDraft] = useState<LeadFormConfig>(saved);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const slug = subdomainFor(gymId);
  const link = leadFormUrl(slug);
  const brand = { name: gym.name, shortName: gym.shortName, monogram: gym.logo.monogram, whatsapp: gym.contact.whatsapp };
  const shareText = `Join us at ${gym.name}! Leave your details and we’ll set up a free trial: ${leadFormUrl(slug, 'whatsapp')}`;

  return (
    <div className={styles.layout}>
      <div className={styles.stack}>
        <Card aria-labelledby="lf-share">
          <CardHeader id="lf-share" title="Share your form" subtitle="Anyone with the link can send you their details. Each one lands in Inquiries." />
          <div className={styles.link}>
            <span className={styles.linkBox}>{link}</span>
            <CopyButton text={link} />
          </div>
          <div className={styles.shareRow}>
            <ButtonAnchor href={link} icon={ExternalLink} aria-label="Open the form (opens in a new tab)" target="_blank" rel="noreferrer">
              Open form
            </ButtonAnchor>
            <ButtonAnchor href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} icon={MessageCircle} aria-label="Share on WhatsApp (opens in a new tab)">
              Share on WhatsApp
            </ButtonAnchor>
          </div>
          <QrBlock url={leadFormUrl(slug, 'poster')} fileName={`${slug}-lead-form-qr.png`} />
          <div>
            <p className="label muted" style={{ marginBottom: 4 }}>
              Links per channel (so you can see where leads come from)
            </p>
            <ul className={styles.channels}>
              {CHANNELS.map((c) => (
                <li key={c} className={styles.channel}>
                  <span>{CHANNEL_LABEL[c]}</span>
                  <CopyButton size="sm" text={leadFormUrl(slug, c)} label="Copy" />
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <StatsCard />

        <Card aria-labelledby="lf-content">
          <CardHeader id="lf-content" title="What the form says" />
          <TextField label="Headline" value={draft.headline} maxLength={80} onChange={(e) => setDraft({ ...draft, headline: e.target.value })} />
          <TextArea label="Intro" value={draft.intro} maxLength={240} onChange={(e) => setDraft({ ...draft, intro: e.target.value })} />
          <TextArea label="Thank-you message" value={draft.thanks} maxLength={240} onChange={(e) => setDraft({ ...draft, thanks: e.target.value })} />
        </Card>

        <Card aria-labelledby="lf-fields">
          <CardHeader id="lf-fields" title="Questions" subtitle="Name and mobile number are always asked." />
          <div>
            {LEAD_FIELDS.map((f) => (
              <div key={f.key} className={styles.fieldRow}>
                <span className="bodySm" style={{ fontWeight: 600 }}>
                  {f.label}
                </span>
                <SegmentedControl<FieldState>
                  label={`${f.label}: ask?`}
                  size="sm"
                  block
                  options={STATE_OPTIONS}
                  value={draft.fields[f.key]}
                  onChange={(v) => setDraft({ ...draft, fields: { ...draft.fields, [f.key]: v } })}
                />
              </div>
            ))}
          </div>
        </Card>

        <div className={styles.saveBar}>
          {save.isSuccess && !dirty ? (
            <span className="bodySm" style={{ color: 'var(--status-success-fg)', fontWeight: 600 }} role="status">
              Saved. The live form is updated.
            </span>
          ) : dirty ? (
            <span className="bodySm muted">Unsaved changes</span>
          ) : null}
          <Button variant="ghost" disabled={!dirty || save.isPending} onClick={() => setDraft(saved)}>
            Discard
          </Button>
          <Button variant="primary" disabled={!dirty || save.isPending} onClick={() => save.mutate(draft)}>
            {save.isPending ? 'Saving…' : 'Save form'}
          </Button>
        </div>
      </div>

      <aside className={styles.preview} aria-label="Live preview">
        <span className="eyebrow">Live preview</span>
        <LeadForm key={JSON.stringify(draft.fields)} config={draft} gym={brand} preview />
      </aside>
    </div>
  );
}

function QrBlock({ url, fileName }: { url: string; fileName: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: '#111111', light: '#ffffff' } }).then(
      (d) => live && setSrc(d),
      () => live && setSrc(null),
    );
    return () => {
      live = false;
    };
  }, [url]);
  return (
    <div className={styles.qr}>
      {src ? <img src={src} alt="QR code that opens your lead form" className={styles.qrImg} /> : <Skeleton width={120} height={120} />}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
        <p className="bodySm muted">Print it on a poster or keep it at the front desk. Scans are tagged “Poster / QR”.</p>
        {src ? (
          <a href={src} download={fileName} className="label" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', color: 'var(--color-brand-text)' }}>
            <Download size={14} aria-hidden /> Download QR code
          </a>
        ) : null}
      </div>
    </div>
  );
}

function StatsCard() {
  const q = useLeadStats();
  const s = q.data;
  return (
    <Card aria-labelledby="lf-stats">
      <CardHeader id="lf-stats" title="How it’s doing" subtitle="All time" />
      {!s ? (
        <Skeleton height={56} />
      ) : (
        <>
          <div className={styles.stats}>
            <div className={styles.stat}>
              <span className="label muted">Visits</span>
              <span className="display3">{s.views}</span>
            </div>
            <div className={styles.stat}>
              <span className="label muted">Submissions</span>
              <span className="display3">{s.submissions}</span>
            </div>
            <div className={styles.stat}>
              <span className="label muted">Became members</span>
              <span className="display3">{s.converted}</span>
            </div>
          </div>
          {Object.keys(s.byChannel).length ? (
            <p className="bodySm muted">
              {Object.entries(s.byChannel)
                .map(([c, n]) => `${CHANNEL_LABEL[c] ?? c}: ${n}`)
                .join(' · ')}
            </p>
          ) : (
            <p className="bodySm muted">No submissions yet. Share the link to start collecting leads.</p>
          )}
        </>
      )}
    </Card>
  );
}
