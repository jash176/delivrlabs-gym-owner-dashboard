import type { CSSProperties } from 'react';

import { hashString } from '@shared/lib/hash';

import styles from './avatar.module.css';

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

/** Initials avatar with a stable hue per name. Decorative: pair it with the visible name. */
export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const hue = hashString(name) % 360;
  const style = { '--avatar-hue': `hsl(${hue} 70% 50%)` } as CSSProperties;
  return (
    <span className={[styles.avatar, size !== 'md' && styles[size]].filter(Boolean).join(' ')} style={style} aria-hidden>
      {initials(name)}
    </span>
  );
}

/** The gym's monogram tile (sidebar, splash). */
export function Monogram({ text, size = 'lg' }: { text: string; size?: 'md' | 'lg' | 'xl' }) {
  return (
    <span className={[styles.avatar, styles.brand, size !== 'md' && styles[size]].filter(Boolean).join(' ')} aria-hidden>
      {text}
    </span>
  );
}
