import type { CSSProperties, ReactNode } from 'react';

import type { OwnerFeatureKey } from '@shared/features/feature-keys';

import { useFeatureAccess } from '@/features/use-feature';
import { useWide } from '@/hooks/use-media-query';
import { layoutRows, type Span } from '@/lib/grid-layout';

import styles from './adaptive-grid.module.css';

export type GridItem = {
  key: string;
  /** Rendered only when enabled. Locked items are summarised elsewhere ("More with Pro"). */
  feature?: OwnerFeatureKey;
  span?: Span;
  render: () => ReactNode;
};

/**
 * Filters items by feature flag first, then packs what remains on the 12-column
 * grid (2 per row, 3 at ≥1280px). Gated items never leave holes.
 */
export function AdaptiveGrid({
  items,
  columns = { base: 2, wide: 3 },
  gap,
  label,
}: {
  items: GridItem[];
  columns?: { base: number; wide: number };
  gap?: number;
  label?: string;
}) {
  const access = useFeatureAccess();
  const wide = useWide();
  const visible = items.filter((i) => access(i.feature).enabled);
  const rows = layoutRows(visible, wide ? columns.wide : columns.base);
  const style = gap !== undefined ? ({ '--grid-gap': `${gap}px` } as CSSProperties) : undefined;

  return (
    <div className={styles.grid} style={style} aria-label={label} role={label ? 'group' : undefined}>
      {rows.flat().map(({ item, cols }) => (
        <div key={item.key} className={styles.cell} style={{ gridColumn: `span ${cols}` }}>
          {item.render()}
        </div>
      ))}
    </div>
  );
}
