import { ArrowRight, Lock, Sparkles } from 'lucide-react';
import { useId } from 'react';

import type { FeatureKey, OwnerFeatureKey } from '@shared/features/feature-keys';
import { FEATURE_LABELS } from '@shared/features/feature-keys';

import { OWNER_FEATURE_COPY } from '@/features/feature-copy';

import { Button } from './button';
import styles from './pro-lock.module.css';

/** TODO: open the plan comparison / billing flow once it exists. */
const seeProPlan = () => {};

const copyFor = (feature: FeatureKey) =>
  feature in OWNER_FEATURE_COPY ? OWNER_FEATURE_COPY[feature as OwnerFeatureKey] : undefined;

/**
 * Upsell for a feature the plan doesn't include. `compact` is an inline row;
 * the default is the full-page treatment used by <FeatureRoute>.
 */
export function ProLock({ feature, compact }: { feature: FeatureKey; compact?: boolean }) {
  const copy = copyFor(feature);
  const Icon = copy?.icon ?? Lock;
  const label = copy?.label ?? FEATURE_LABELS[feature];
  const titleId = useId();

  if (compact) {
    return (
      <div className={`${styles.lock} ${styles.compact}`}>
        <span className={styles.icon} aria-hidden>
          <Icon size={18} />
        </span>
        <div className={styles.text}>
          <p className="label">
            {label} <span className="srOnly">— included with Pro</span>
          </p>
          <p className="bodySm muted">{copy?.pitch}</p>
        </div>
        <Button size="sm" variant="brand" onClick={seeProPlan} iconRight={ArrowRight}>
          See Pro plan
        </Button>
      </div>
    );
  }

  return (
    <section className={`${styles.lock} ${styles.page}`} aria-labelledby={titleId}>
      <span className={styles.badge}>
        <Sparkles size={12} aria-hidden /> Pro
      </span>
      <span className={styles.icon} aria-hidden>
        <Icon size={24} />
      </span>
      <div className={styles.text}>
        <h1 className="title1" id={titleId}>
          {label} is part of Pro
        </h1>
        <p className="body muted">{copy?.pitch} Upgrade to unlock it for your whole team.</p>
      </div>
      <Button variant="primary" size="lg" onClick={seeProPlan} iconRight={ArrowRight}>
        See Pro plan
      </Button>
    </section>
  );
}

/** One "More with Pro" card listing every locked feature — never a wall of lock tiles. */
export function ProLockSummary({ features }: { features: OwnerFeatureKey[] }) {
  const titleId = useId();
  if (features.length === 0) return null;
  return (
    <section className={styles.lock} aria-labelledby={titleId}>
      <div className={styles.summaryHead}>
        <h2 className="title2" id={titleId}>
          More with Pro
        </h2>
        <span className={styles.badge}>
          <Sparkles size={12} aria-hidden /> Pro
        </span>
      </div>
      <ul className={styles.list}>
        {features.map((f) => {
          const c = OWNER_FEATURE_COPY[f];
          return (
            <li key={f} className={styles.item}>
              <span className={styles.itemIcon} aria-hidden>
                <c.icon size={15} />
              </span>
              <span className={styles.itemText}>
                <span className="label">{c.label}</span>
                <span className="labelSm muted" style={{ fontWeight: 500 }}>
                  {c.pitch}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <Button variant="primary" onClick={seeProPlan} iconRight={ArrowRight}>
        See Pro plan
      </Button>
    </section>
  );
}
