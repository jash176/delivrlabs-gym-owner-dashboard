import type { CSSProperties } from 'react';

import styles from './states.module.css';

/** Placeholder block shown while data loads. Purely decorative. */
export function Skeleton({ width = '100%', height = 14, radius, style }: { width?: number | string; height?: number | string; radius?: number | string; style?: CSSProperties }) {
  return <span aria-hidden className={styles.skeleton} style={{ width, height, borderRadius: radius, ...style }} />;
}
