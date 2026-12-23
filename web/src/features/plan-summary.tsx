import { Check, EyeOff, Lock } from 'lucide-react';

import { OWNER_FEATURES } from '@shared/features/feature-keys';

import { useGym } from '@/app/config-context';
import { Pill } from '@/components/ui/pill';
import { useFeatureAccess } from '@/features/use-feature';
import styles from '@/routes/settings.module.css';

import { OWNER_FEATURE_COPY } from './feature-copy';

/** Plan name and the state of every owner feature. Read-only. One of the few places that names the plan. */
export function PlanSummary() {
  const { plan } = useGym();
  const access = useFeatureAccess();
  return (
    <>
      <p className={styles.planLine}>
        <Pill tone={plan === 'PRO' ? 'solid' : 'neutral'} size="md">
          {plan === 'PRO' ? 'Pro plan' : 'Starter plan'}
        </Pill>
        <span className="bodySm muted">Set by your plan and any changes your account manager has made.</span>
      </p>
      <ul className={styles.featureList}>
        {OWNER_FEATURES.map((key) => {
          const c = OWNER_FEATURE_COPY[key];
          const a = access(key);
          return (
            <li key={key} className={styles.featureRow}>
              <span className={styles.featureIcon} aria-hidden>
                <c.icon size={16} />
              </span>
              <span className={styles.featureText}>
                <span className="label">{c.label}</span>
                <span className="labelSm muted" style={{ fontWeight: 500 }}>
                  {c.pitch}
                </span>
              </span>
              {a.enabled ? (
                <Pill tone="success" icon={Check}>
                  Included
                </Pill>
              ) : a.locked ? (
                <Pill tone="warning" icon={Lock}>
                  Pro only
                </Pill>
              ) : (
                <Pill icon={EyeOff}>Turned off</Pill>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
