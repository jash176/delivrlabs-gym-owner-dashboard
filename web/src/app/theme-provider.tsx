import '@fontsource/archivo-black/400.css';
import '@fontsource/fraunces/600.css';
import '@fontsource/space-grotesk/700.css';

import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';

import type { GymConfig } from '@shared/config/gym-config.types';
import { buildTheme, type Scheme, type Theme } from '@shared/theme/build-theme';

import { usePrefersDark } from '@/hooks/use-media-query';

import { themeToCssVars } from './theme-vars';

const ThemeContext = createContext<Theme | null>(null);

/**
 * Builds the gym's theme for the resolved colour mode and writes every token to
 * `:root` as a CSS variable. `system` follows `prefers-color-scheme` live.
 */
export function ThemeProvider({ config, children }: { config: GymConfig; children: ReactNode }) {
  const prefersDark = usePrefersDark();
  const scheme: Scheme = config.mode === 'system' ? (prefersDark ? 'dark' : 'light') : config.mode;
  const theme = useMemo(() => buildTheme(config, scheme), [config, scheme]);
  const display = config.typography.display;

  useLayoutEffect(() => {
    const root = document.documentElement;
    const vars = themeToCssVars(theme, display);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    root.style.colorScheme = theme.scheme;
    root.dataset.scheme = theme.scheme;
  }, [theme, display]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('useTheme must be used inside <ThemeProvider>');
  return t;
}
