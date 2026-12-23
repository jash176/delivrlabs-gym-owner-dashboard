import { describe, expect, it } from 'vitest';

import { GYMS } from '@shared/config/gyms';
import type { GymConfig } from '@shared/config/gym-config.types';
import { buildTheme, type Scheme } from '@shared/theme/build-theme';
import { contrastRatio, ensureContrast, hexToRgb, hslToHex, hexToHsl, mix, rgbToHex } from '@shared/theme/color';
import { createRng } from '@shared/services/mock/rng';

const withBrand = (primary: string, accent: string): GymConfig => ({
  ...GYMS['iron-peak'],
  colors: { primary, accent },
});

function randomHex(next: () => number): string {
  return rgbToHex({ r: next() * 255, g: next() * 255, b: next() * 255 });
}

describe('colour maths', () => {
  it('round-trips hex ↔ rgb ↔ hsl', () => {
    for (const hex of ['#FF5A1F', '#6B8F71', '#E6FF00', '#000000', '#FFFFFF']) {
      expect(rgbToHex(hexToRgb(hex))).toBe(hex);
      expect(hslToHex(hexToHsl(hex))).toBe(hex);
    }
  });

  it('contrast ratio is 21 for black on white and symmetric', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#123456', '#ABCDEF')).toBeCloseTo(contrastRatio('#ABCDEF', '#123456'), 10);
  });

  it('mix interpolates endpoints', () => {
    expect(mix('#000000', '#FFFFFF', 0)).toBe('#000000');
    expect(mix('#000000', '#FFFFFF', 1)).toBe('#FFFFFF');
  });

  it('ensureContrast reaches the requested ratio', () => {
    const rng = createRng(7);
    for (let i = 0; i < 300; i++) {
      const fg = randomHex(rng.next);
      const bg = randomHex(rng.next);
      expect(contrastRatio(ensureContrast(fg, bg, 4.5), bg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('buildTheme accessibility on random brands', () => {
  const rng = createRng(20261223);
  const brands = Array.from({ length: 520 }, () => [randomHex(rng.next), randomHex(rng.next)] as const);

  for (const scheme of ['light', 'dark'] as Scheme[]) {
    it(`meets AA for 520 random brand colours in ${scheme} mode`, () => {
      for (const [p, a] of brands) {
        const { colors: c } = buildTheme(withBrand(p, a), scheme);
        const ctx = `${scheme} primary=${p}`;
        expect(contrastRatio(c.onPrimary, c.primary), ctx).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.onAccent, c.accent), ctx).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.brandText, c.bg), ctx).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.brandText, c.surface), ctx).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.brandText, c.primaryMuted), ctx).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.graphic, c.bg), ctx).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(c.graphic, c.surface), ctx).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(c.text, c.surface), ctx).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.textMuted, c.surface), ctx).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it('keeps Pulse yellow readable in light mode', () => {
    const { colors: c } = buildTheme(GYMS.pulse, 'light');
    expect(c.primary).toBe('#E6FF00');
    expect(c.onPrimary).toBe('#111111'); // dark text on the yellow button
    expect(c.brandText).not.toBe('#E6FF00'); // darkened for white surfaces
    expect(c.graphic).not.toBe('#E6FF00');
    expect(contrastRatio(c.brandText, c.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.graphic, c.surface)).toBeGreaterThanOrEqual(3);
  });

  it('radius follows each gym', () => {
    expect(buildTheme(GYMS['iron-peak'], 'dark').radius.md).toBe(6);
    expect(buildTheme(GYMS['zen-flow'], 'light').radius.md).toBe(20);
    expect(buildTheme(GYMS.pulse, 'light').radius.md).toBe(14);
  });
});
