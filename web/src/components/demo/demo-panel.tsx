import { Check, EyeOff, Lock, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';

import type { ColorMode, GymId, Plan } from '@shared/config/gym-config.types';
import { GYMS, GYM_IDS } from '@shared/config/gyms';
import { OWNER_FEATURES, type OwnerFeatureKey } from '@shared/features/feature-keys';
import { resolveFeature, type FeatureState } from '@shared/features/resolve-features';

import { useConfigState } from '@/app/config-context';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Checkbox, SegmentedControl } from '@/components/ui/inputs';
import { Pill } from '@/components/ui/pill';
import { OWNER_FEATURE_COPY } from '@/features/feature-copy';

import styles from './demo-panel.module.css';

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

const label = (s: string) => s[0].toUpperCase() + s.slice(1).toLowerCase();

/** Floating "Demo" button + drawer. Lazy-loaded; excluded from production bundles. */
export default function DemoPanel() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={styles.fab} data-demo-fab onClick={() => setOpen(true)} aria-haspopup="dialog">
        <SlidersHorizontal size={14} aria-hidden /> Demo
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Demo controls" side="left">
        <DemoControls />
      </Drawer>
    </>
  );
}

function DemoControls() {
  const { demo, setDemo, config } = useConfigState();
  const gymDefaults = GYMS[demo.gymId];

  const setOverride = (key: OwnerFeatureKey, v: Tri) => {
    const next = { ...demo.overrides };
    if (v === 'default') delete next[key];
    else next[key] = v === 'on';
    setDemo({ overrides: next });
  };

  return (
    <>
      <section className={styles.section}>
        <h3 className="eyebrow">Gym</h3>
        <SegmentedControl<GymId>
          label="Gym"
          block
          options={GYM_IDS.map((id) => ({ value: id, label: GYMS[id].shortName }))}
          value={demo.gymId}
          onChange={(gymId) => setDemo({ gymId, plan: null, overrides: {}, mode: null })}
        />
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h3 className="eyebrow">Plan</h3>
          <span className="labelSm muted">Gym default: {label(gymDefaults.plan)}</span>
        </div>
        <SegmentedControl<'default' | Plan>
          label="Plan"
          block
          options={[
            { value: 'default', label: 'Gym default' },
            { value: 'STARTER', label: 'Starter' },
            { value: 'PRO', label: 'Pro' },
          ]}
          value={demo.plan ?? 'default'}
          onChange={(v) => setDemo({ plan: v === 'default' ? null : v })}
        />
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h3 className="eyebrow">Colour mode</h3>
          <span className="labelSm muted">Gym default: {label(gymDefaults.mode)}</span>
        </div>
        <SegmentedControl<'default' | ColorMode>
          label="Colour mode"
          block
          options={[
            { value: 'default', label: 'Default' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ]}
          value={demo.mode ?? 'default'}
          onChange={(v) => setDemo({ mode: v === 'default' ? null : v })}
        />
      </section>

      <div className={styles.toggles}>
        <Checkbox
          label="Simulate config error"
          description="The next config fetch fails; shows the retry screen."
          checked={demo.forceConfigError}
          onChange={(v) => setDemo({ forceConfigError: v })}
        />
        <Checkbox
          label="Slow network"
          description="Every request takes ~4× longer."
          checked={demo.slowNetwork}
          onChange={(v) => setDemo({ slowNetwork: v })}
        />
      </div>

      <section className={styles.section}>
        <h3 className="eyebrow">Owner features</h3>
        <div>
          {OWNER_FEATURES.map((key) => {
            const o = demo.overrides[key];
            const value: Tri = o === undefined ? 'default' : o ? 'on' : 'off';
            const s = STATE_PILL[resolveFeature(key, config.plan, config.featureOverrides)];
            return (
              <div key={key} className={styles.feature}>
                <span className={styles.featureName}>{OWNER_FEATURE_COPY[key].label}</span>
                <Pill tone={s.tone} icon={s.icon}>
                  {s.label}
                </Pill>
                <div className={styles.featureControl}>
                  <SegmentedControl<Tri>
                    label={`${OWNER_FEATURE_COPY[key].label} override`}
                    size="sm"
                    block
                    options={TRI}
                    value={value}
                    onChange={(v) => setOverride(key, v)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <Button variant="ghost" onClick={() => setDemo({ overrides: {}, plan: null, mode: null })}>
        Reset plan, mode and overrides
      </Button>
    </>
  );
}
