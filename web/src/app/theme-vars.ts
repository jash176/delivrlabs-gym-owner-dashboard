import type { DisplayFont } from '@shared/config/gym-config.types';
import type { Theme, ThemeColors } from '@shared/theme/build-theme';

/** CSS font stacks for each gym's display face (web counterpart of DISPLAY_FONT_FAMILY). */
export const DISPLAY_FONT_CSS: Record<DisplayFont, { family: string; weight: number; tracking: string }> = {
  'archivo-black': { family: "'Archivo Black', var(--font-body)", weight: 400, tracking: '-0.01em' },
  fraunces: { family: "'Fraunces', Georgia, serif", weight: 600, tracking: '-0.015em' },
  'space-grotesk': { family: "'Space Grotesk', var(--font-body)", weight: 700, tracking: '-0.02em' },
  system: { family: 'var(--font-body)', weight: 700, tracking: '-0.01em' },
};

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * Flatten a theme into CSS custom properties: `--color-*` for every role,
 * `--status-<tone>-<fg|bg|on>`, `--radius-*`, `--space-*` and the display font.
 */
export function themeToCssVars(theme: Theme, display: DisplayFont): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [role, value] of Object.entries(theme.colors) as [keyof ThemeColors, string][]) {
    vars[`--color-${kebab(role)}`] = value;
  }
  for (const [tone, set] of Object.entries(theme.status)) {
    vars[`--status-${tone}-fg`] = set.fg;
    vars[`--status-${tone}-bg`] = set.bg;
    vars[`--status-${tone}-on`] = set.on;
  }
  for (const [k, v] of Object.entries(theme.radius)) vars[`--radius-${k}`] = `${v}px`;
  for (const [k, v] of Object.entries(theme.space)) vars[`--space-${k}`] = `${v}px`;
  const font = DISPLAY_FONT_CSS[display];
  vars['--font-display'] = font.family;
  vars['--font-display-weight'] = String(font.weight);
  vars['--font-display-tracking'] = font.tracking;
  return vars;
}
