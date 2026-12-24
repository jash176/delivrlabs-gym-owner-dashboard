import { CalendarPlus, ExternalLink, Mail, Pause, Play, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router';

import { gymAddress, gymUrl } from '@/app/resolve-gym';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { Button, ButtonAnchor } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { TextField } from '@/components/ui/inputs';
import { Pill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';

import { GymForm } from './gym-form';
import { extendSubscription, inviteStaff, setGymStatus, updateGym, useGymDetail, usePlatformWrite, type GymDetail, type StaffRow } from './platform-api';
import styles from './platform.module.css';

const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const ROLE = { owner: 'Owner', front_desk: 'Front desk' } as const;

export function GymDetailPage() {
  const { id = '' } = useParams();
  const q = useGymDetail(id);
  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load this gym" error={q.error} onRetry={() => void q.refetch()} />
      </Card>
    );
  if (q.status === 'pending') return <Skeleton height={600} radius="var(--radius-lg)" />;
  if (!q.data)
    return (
      <Card>
        <EmptyState title="Gym not found" description="It may have been removed." />
      </Card>
    );
  // Remount the form when the saved data changes (after a save), so it shows what the database has.
  return <Detail key={q.dataUpdatedAt} gym={q.data} />;
}

function Detail({ gym }: { gym: GymDetail }) {
  const save = usePlatformWrite((d: GymDetail['draft']) => updateGym(gym.id, d));
  const status = usePlatformWrite((s: 'active' | 'suspended') => setGymStatus(gym.id, s));
  const extend = usePlatformWrite(() => extendSubscription(gym.id, 12));
  const [saved, setSaved] = useState(false);
  const d = gym.draft;
  const suspended = gym.status === 'suspended';

  const actions = (
    <>
      <Card aria-labelledby="gym-status">
        <CardHeader id="gym-status" title="Account" actions={suspended ? <Pill tone="danger" dot>Suspended</Pill> : <Pill tone="success" dot>Active</Pill>} />
        <dl className={styles.facts}>
          <dt>Web address</dt>
          <dd className={styles.address}>{gymAddress(d.slug)}</dd>
          <dt>Subscription</dt>
          <dd>
            {fmtDate(d.subscriptionStartedOn)} – {fmtDate(d.subscriptionEndsOn)}
          </dd>
        </dl>
        <div className={styles.stackSm} style={{ marginTop: 14 }}>
          <ButtonAnchor href={gymUrl(d.slug)} icon={ExternalLink} block>
            Open dashboard
          </ButtonAnchor>
          <Button icon={CalendarPlus} block disabled={extend.isPending} onClick={() => extend.mutate(undefined)}>
            {extend.isPending ? 'Extending…' : 'Extend by a year (₹5,000)'}
          </Button>
          <Button
            icon={suspended ? Play : Pause}
            variant={suspended ? 'primary' : 'danger'}
            block
            disabled={status.isPending}
            onClick={() => {
              if (suspended || window.confirm(`Suspend ${d.name}? Staff lose access and the public lead form and receipts stop working until you reactivate it.`))
                status.mutate(suspended ? 'active' : 'suspended');
            }}>
            {suspended ? 'Reactivate gym' : 'Suspend gym'}
          </Button>
          {status.error || extend.error ? <p className={styles.formError}>{((status.error ?? extend.error) as Error).message}</p> : null}
        </div>
      </Card>
      <StaffCard gym={gym} />
    </>
  );

  return (
    <PageStack className="fadeIn">
      <PageHeader back={{ to: '/', label: 'Gyms' }} title={d.name} description={saved ? 'Saved. The gym sees the changes the next time its dashboard loads.' : 'Edit branding, plan, features and plans. Changes apply on the next page load.'} />
      <GymForm
        mode="edit"
        initial={d}
        busy={save.isPending}
        error={save.error instanceof Error ? save.error.message : null}
        submitLabel="Save changes"
        onSubmit={(draft) => save.mutate(draft, { onSuccess: () => setSaved(true) })}
        aside={actions}
      />
    </PageStack>
  );
}

function StaffCard({ gym }: { gym: GymDetail }) {
  const [adding, setAdding] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const resend = usePlatformWrite((s: StaffRow) => inviteStaff({ gymId: gym.id, slug: gym.draft.slug, email: s.email, name: s.fullName, role: s.role }));
  return (
    <Card aria-labelledby="gym-staff">
      <CardHeader
        id="gym-staff"
        title="Staff"
        actions={
          <Button size="sm" icon={UserPlus} onClick={() => setAdding(true)}>
            Add
          </Button>
        }
      />
      {gym.staff.length === 0 ? <p className="bodySm muted">No one yet. Add the owner.</p> : null}
      {gym.staff.map((s) => (
        <div key={s.userId} className={styles.staffRow}>
          <div className={styles.staffText}>
            <p className="label">{s.fullName || s.email}</p>
            <p className="labelSm muted">
              {ROLE[s.role]} · {s.lastSignInAt ? `last seen ${fmtDate(s.lastSignInAt)}` : s.confirmed ? 'never signed in' : 'invite pending'}
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            icon={Mail}
            disabled={resend.isPending}
            onClick={() => resend.mutate(s, { onSuccess: () => setSentTo(s.email) })}
            aria-label={`Email ${s.email} a link to set a password`}>
            {s.lastSignInAt ? 'Reset link' : 'Resend'}
          </Button>
        </div>
      ))}
      {sentTo ? (
        <p className="labelSm muted" role="status">
          Sent to {sentTo}.
        </p>
      ) : null}
      {resend.error ? <p className={styles.formError}>{(resend.error as Error).message}</p> : null}
      <AddStaffDrawer gym={gym} open={adding} onClose={() => setAdding(false)} />
    </Card>
  );
}

function AddStaffDrawer({ gym, open, onClose }: { gym: GymDetail; open: boolean; onClose: () => void }) {
  const hasOwner = gym.staff.some((s) => s.role === 'owner');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'owner' | 'front_desk'>(hasOwner ? 'front_desk' : 'owner');
  const add = usePlatformWrite(() => inviteStaff({ gymId: gym.id, slug: gym.draft.slug, email, name, role }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.includes('@') || add.isPending) return;
    add.mutate(undefined, {
      onSuccess: () => {
        setName('');
        setEmail('');
        onClose();
      },
    });
  };
  return (
    <Drawer open={open} onClose={onClose} title={`Add staff to ${gym.draft.shortName}`}>
      <form onSubmit={submit} className={styles.section} noValidate>
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className={styles.stackSm}>
          <span className="label">Role</span>
          <label className="bodySm">
            <input type="radio" name="role" checked={role === 'front_desk'} onChange={() => setRole('front_desk')} /> Front desk: members, payments, check-ins (no settings or revenue analytics)
          </label>
          <label className="bodySm">
            <input type="radio" name="role" checked={role === 'owner'} onChange={() => setRole('owner')} /> Owner: everything
          </label>
        </div>
        {add.error ? <p className={styles.formError}>{(add.error as Error).message}</p> : null}
        <div className={styles.formActions}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" icon={Mail} disabled={add.isPending || !email.includes('@')}>
            {add.isPending ? 'Sending…' : 'Send invite'}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}
