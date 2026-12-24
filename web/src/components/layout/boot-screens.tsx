import { CloudOff, RotateCw, WifiOff } from 'lucide-react';
import type { CSSProperties } from 'react';

import { BUILD_GYMS, type BuildGym } from '@shared/config/build-gyms';

import { Button } from '@/components/ui/button';

import styles from './boot-screens.module.css';

/**
 * Identity to show before the gym's config arrives: the bundled demo gyms by id or subdomain,
 * otherwise a neutral mark (a database gym's branding isn't known until its config loads).
 */
export function bootIdentity(gymId: string): Pick<BuildGym, 'name' | 'monogram' | 'brandColor' | 'onBrandColor'> {
  const g = Object.values(BUILD_GYMS).find((b) => b.id === gymId || b.id.replace(/-/g, '') === gymId);
  if (g) return g;
  return { name: 'Gym', monogram: (gymId[0] ?? 'G').toUpperCase(), brandColor: '#1F2430', onBrandColor: '#F4F5F7' };
}

/** Branded splash while the gym config loads (~600ms). Uses build-time identity only. */
export function Splash({ gymId }: { gymId: string }) {
  const g = bootIdentity(gymId);
  const style = { '--boot-bg': g.brandColor, '--boot-ink': g.onBrandColor } as CSSProperties;
  return (
    <div className={styles.screen} style={style} role="status" aria-live="polite">
      <div className={styles.inner}>
        <span className={styles.mark} aria-hidden>
          {g.monogram}
        </span>
        <div>
          <p className={styles.name}>{g.name} Admin</p>
          <p className={styles.sub}>Loading your gym…</p>
        </div>
        <span className={styles.bar} aria-hidden />
      </div>
    </div>
  );
}

/** Config fetch failed: retry, or continue on the cached / fallback config. */
export function ConfigErrorScreen({ message, onRetry, onOffline }: { message?: string; onRetry: () => void; onOffline: () => void }) {
  return (
    <main className={`${styles.screen} ${styles.errorScreen}`}>
      <div className={styles.card} role="alert">
        <span className={styles.errIcon} aria-hidden>
          <CloudOff size={24} />
        </span>
        <div>
          <h1 className="title1">Can’t reach the server</h1>
          <p className="bodySm muted" style={{ marginTop: 6 }}>
            {message ?? 'Check your connection and try again.'} You can keep working offline with your last saved settings.
          </p>
        </div>
        <div className={styles.actions}>
          <Button variant="primary" icon={RotateCw} onClick={onRetry} autoFocus>
            Try again
          </Button>
          <Button icon={WifiOff} onClick={onOffline}>
            Continue offline
          </Button>
        </div>
      </div>
    </main>
  );
}
