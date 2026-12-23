/** Mirrors mobile `src/theme/build-theme.ts` — keep behaviour identical. */
import type { DisplayFont, GymConfig } from '@shared/config/gym-config.types';

import { contrastRatio, ensureContrast, isLight, luminance, mix, shiftLightness } from './color';
import { INK, neutrals, PAPER, space, statusColors, type StatusColors } from './tokens';

export type Scheme = 'light' | 'dark';

export type ThemeColors = {
  bg: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryPressed: string;
  primaryMuted: string;
  onPrimary: string;
  accent: string;
  onAccent: string;
  /** Primary adjusted to ≥ 4.5:1 on bg and surface — links, numbers, icons. */
  brandText: string;
  focus: string;
  /** Fills for charts, rings and bars: primary when it reaches 3:1 on surface, else a darkened/lightened brand. */
  graphic: string;
  overlay: string;
};

export type Theme = {
  scheme: Scheme;
  colors: ThemeColors;
  status: StatusColors;
  space: typeof space;
  radius: { sm: number; md: number; lg: number; pill: number };
  fonts: { display: string | undefined };
};

export const DISPLAY_FONT_FAMILY: Record<DisplayFont, string | undefined> = {
  'archivo-black': 'ArchivoBlack_400Regular',
  fraunces: 'Fraunces_600SemiBold',
  'space-grotesk': 'SpaceGrotesk_700Bold',
  system: undefined,
};

/** Pick ink or paper for text on `bg`; returns the colour and whether it reaches AA. */
export function pickOn(bg: string): { on: string; ok: boolean } {
  const onInk = contrastRatio(INK, bg);
  const onPaper = contrastRatio(PAPER, bg);
  const on = onInk >= onPaper ? INK : PAPER;
  return { on, ok: Math.max(onInk, onPaper) >= 4.5 };
}

/**
 * Make `fill` usable as a button background: choose ink/paper text and, if neither
 * reaches 4.5:1, push the fill away from the chosen text colour until it does.
 */
export function solidPair(fill: string): { fill: string; on: string } {
  const { on, ok } = pickOn(fill);
  if (ok) return { fill: fill.toUpperCase(), on };
  return { fill: ensureContrast(fill, on, 4.5), on };
}

export function buildTheme(config: GymConfig, scheme: Scheme): Theme {
  const base = neutrals[scheme];
  // A whisper of the brand in the neutrals gives each gym its own temperature.
  const tint = (c: string, t: number) => mix(c, config.colors.primary, t);
  const bg = tint(base.bg, scheme === 'dark' ? 0.025 : 0.02);
  const surface = tint(base.surface, scheme === 'dark' ? 0.03 : 0.0);
  const surfaceRaised = tint(base.surfaceRaised, scheme === 'dark' ? 0.04 : 0.0);
  const border = tint(base.border, 0.06);

  const primaryPair = solidPair(config.colors.primary);
  const accentPair = solidPair(config.colors.accent);
  const primary = primaryPair.fill;

  const pressedDelta = isLight(primary) ? -8 : 8;
  const primaryPressed = shiftLightness(primary, pressedDelta);
  const primaryMuted = mix(bg, config.colors.primary, scheme === 'dark' ? 0.16 : 0.12);

  // Must read on bg, surface and the tinted primaryMuted chips. All three sit on the
  // same side of mid-grey, so repeated nudging moves in one direction and converges.
  let brandText = config.colors.primary;
  for (let i = 0; i < 4; i++) {
    for (const against of [bg, surface, primaryMuted]) brandText = ensureContrast(brandText, against, 4.5);
  }

  return {
    scheme,
    colors: {
      bg,
      surface,
      surfaceRaised,
      border,
      text: base.text,
      textMuted: base.textMuted,
      primary,
      primaryPressed,
      primaryMuted,
      onPrimary: primaryPair.on,
      accent: accentPair.fill,
      onAccent: accentPair.on,
      brandText,
      focus: brandText,
      graphic: contrastRatio(primary, surface) >= 3 && contrastRatio(primary, bg) >= 3 ? primary : ensureContrast(ensureContrast(primary, surface, 3), bg, 3),
      overlay: luminance(bg) > 0.5 ? 'rgba(10,10,12,0.45)' : 'rgba(0,0,0,0.6)',
    },
    status: statusColors[scheme],
    space,
    radius: {
      sm: Math.max(4, Math.round(config.shape.radius * 0.5)),
      md: config.shape.radius,
      lg: Math.round(config.shape.radius * 1.4),
      pill: 999,
    },
    fonts: { display: DISPLAY_FONT_FAMILY[config.typography.display] },
  };
}
