import { describe, expect, it } from 'vitest';

import { GYMS } from '@shared/config/gyms';
import { buildTheme } from '@shared/theme/build-theme';

import { resolveGymId } from './resolve-gym';
import { themeToCssVars } from './theme-vars';

describe('resolveGymId', () => {
  it('prefers the subdomain', () => {
    expect(resolveGymId({ hostname: 'pulse.localhost', search: '?gym=zen-flow', envGymId: 'iron-peak' })).toBe('pulse');
    expect(resolveGymId({ hostname: 'zenflow.localhost', search: '' })).toBe('zen-flow');
    expect(resolveGymId({ hostname: 'ironpeak.localhost', search: '' })).toBe('iron-peak');
  });

  it('a public /join/<gym> link picks its gym on any host', () => {
    expect(resolveGymId({ hostname: 'localhost', search: '', pathname: '/join/zenflow' })).toBe('zen-flow');
    expect(resolveGymId({ hostname: 'pulse.localhost', search: '', pathname: '/join/zenflow' })).toBe('pulse');
  });

  it('falls back to ?gym= (id or subdomain form), then VITE_GYM_ID, then Iron Peak', () => {
    expect(resolveGymId({ hostname: 'localhost', search: '?gym=zen-flow' })).toBe('zen-flow');
    expect(resolveGymId({ hostname: 'localhost', search: '?gym=zenflow' })).toBe('zen-flow');
    expect(resolveGymId({ hostname: 'localhost', search: '', envGymId: 'pulse' })).toBe('pulse');
    expect(resolveGymId({ hostname: 'localhost', search: '?gym=nope', envGymId: 'nope' })).toBe('iron-peak');
    expect(resolveGymId({ hostname: 'admin.example.com', search: '' })).toBe('iron-peak');
  });
});

describe('themeToCssVars', () => {
  const vars = themeToCssVars(buildTheme(GYMS.pulse, 'light'), 'space-grotesk');

  it('writes every colour role, status colour, radius, spacing and the display font', () => {
    for (const k of ['--color-bg', '--color-surface-raised', '--color-primary-muted', '--color-on-primary', '--color-brand-text', '--color-graphic', '--color-focus', '--color-overlay'])
      expect(vars[k], k).toBeTruthy();
    expect(vars['--status-danger-fg']).toBe('#C2261C');
    expect(vars['--radius-md']).toBe('14px');
    expect(vars['--space-lg']).toBe('24px');
    expect(vars['--space-xxl']).toBe('48px');
    expect(vars['--font-display']).toContain('Space Grotesk');
  });
});
