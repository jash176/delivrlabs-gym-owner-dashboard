import { CircleCheck, ExternalLink, MailWarning } from 'lucide-react';
import { useState } from 'react';

import { gymAddress, gymUrl } from '@/app/resolve-gym';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { ButtonAnchor, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

import { emptyDraft, GymForm } from './gym-form';
import { createGym, usePlatformWrite } from './platform-api';
import styles from './platform.module.css';

type Done = { gymId: string; slug: string; name: string; email: string; invite: 'invite' | 'reset' | 'failed'; inviteError?: string };

/** Create a gym in one go: identity, branding, plans, features and the owner's invite. */
export function NewGymPage() {
  const [initial] = useState(emptyDraft);
  const [done, setDone] = useState<Done | null>(null);
  const create = usePlatformWrite((v: Parameters<typeof createGym>) => createGym(...v));

  if (done)
    return (
      <PageStack className="fadeIn">
        <Card>
          <div className={styles.stackSm} role="status" style={{ alignItems: 'flex-start' }}>
            {done.invite === 'failed' ? <MailWarning size={28} aria-hidden /> : <CircleCheck size={28} aria-hidden />}
            <h2 className="title1">{done.name} is set up</h2>
            <p className="bodySm muted">
              {done.invite === 'invite'
                ? `We emailed ${done.email} a link to set their password. It opens ${gymAddress(done.slug)}.`
                : done.invite === 'reset'
                  ? `${done.email} already had an account: they were added as owner and emailed a link to set a password.`
                  : `The gym was created, but the invite to ${done.email} failed (${done.inviteError}). Resend it from the gym page.`}
            </p>
            <div className={styles.formActions} style={{ justifyContent: 'flex-start' }}>
              <ButtonLink to={`/gyms/${done.gymId}`} variant="primary">
                Open gym
              </ButtonLink>
              <ButtonAnchor href={gymUrl(done.slug)} icon={ExternalLink}>
                Open dashboard
              </ButtonAnchor>
              <ButtonLink to="/">All gyms</ButtonLink>
            </div>
          </div>
        </Card>
      </PageStack>
    );

  return (
    <PageStack className="fadeIn">
      <PageHeader back={{ to: '/', label: 'Gyms' }} title="New gym" description="Everything the gym needs on day one. You can change any of it later except the web address." />
      <GymForm
        mode="new"
        initial={initial}
        busy={create.isPending}
        error={create.error instanceof Error ? create.error.message : null}
        submitLabel="Create gym and invite owner"
        onSubmit={(draft, owner) =>
          create.mutate([draft, owner], {
            onSuccess: (r) => setDone({ gymId: r.gymId, slug: draft.slug, name: draft.name, email: owner.email, invite: r.invite, inviteError: r.inviteError }),
          })
        }
      />
    </PageStack>
  );
}
