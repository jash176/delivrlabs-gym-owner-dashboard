import { Check, EyeOff, Lock } from 'lucide-react';

import type { Plan } from '@shared/config/gym-config.types';
import { OWNER_FEATURES, type OwnerFeatureKey } from '@shared/features/feature-keys';
import { resolveFeature, type FeatureOverrides, type FeatureState } from '@shared/features/resolve-features';

import { SegmentedControl } from '@/components/ui/inputs';
import { Pill } from '@/components/ui/pill';
import { OWNER_FEATURE_COPY } from '@/features/feature-copy';

import styles from './feature-overrides.module.css';

type Tri = 'default' | 'on' | 'off';
const TRI = [
  { value: 'default', label: 'Default' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
] as const;

const STATE_PILL: Record<FeatureState, { tone: 'success' | 'warning' | 'neutral'; icon: typeof Check; label: string }> = {
  enabled: { tone: 'success', icon: Check, label: 'Enabled' },
  locked: { tone: 'warning', icon: Lock, label: 'Locked' },
  hidden: { tone: 'neutral', icon: EyeOff, label: 'Hidden' },
};

/**
 * Per-feature Default / On / Off switches with the resulting state (Enabled, Locked, Hidden).
 * Used by the demo panel and the platform's gym form.
 */
export function FeatureOverridesEditor({
  plan,
  overrides,
  onChange,
}: {
  plan: Plan;
  overrides: FeatureOverrides;
  onChange: (next: FeatureOverrides) => void;
}) {
  const set = (key: OwnerFeatureKey, v: Tri) => {
    const next = { ...overrides };
    if (v === 'default') delete next[key];
    else next[key] = v === 'on';
    onChange(next);
  };
  return (
    <div>
      {OWNER_FEATURES.map((key) => {
        const o = overrides[key];
        const value: Tri = o === undefined ? 'default' : o ? 'on' : 'off';
        const s = STATE_PILL[resolveFeature(key, plan, overrides)];
        return (
          <div key={key} className={styles.feature}>
            <span className={styles.featureName}>{OWNER_FEATURE_COPY[key].label}</span>
            <Pill tone={s.tone} icon={s.icon}>
              {s.label}
            </Pill>
            <div className={styles.featureControl}>
              <SegmentedControl<Tri> label={`${OWNER_FEATURE_COPY[key].label} override`} size="sm" block options={TRI} value={value} onChange={(v) => set(key, v)} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
