import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { RouterProvider } from 'react-router';

import { getBuildGym } from '@shared/config/build-gyms';

import { ConfigErrorScreen, Splash } from '@/components/layout/boot-screens';
import { FeatureProvider } from '@/features/feature-context';
import { useDemoSync } from '@/hooks/use-data';

import { ConfigProvider, useConfigState } from './config-context';
import { useDocumentHead } from './document-head';
import { queryClient } from './query-client';
import { router } from './router';
import { ThemeProvider, useTheme } from './theme-provider';

/** Demo controls ship only in dev or with VITE_DEMO=1; the import is dropped from production bundles otherwise. */
// The condition is written inline (not via DEMO_ENABLED) so the bundler can drop the import statically.
const DemoPanel =
  import.meta.env.DEV || import.meta.env.VITE_DEMO === '1' ? lazy(() => import('@/components/demo/demo-panel')) : null;

function DemoSync() {
  useDemoSync();
  return null;
}

function Head() {
  const { status, config, demo } = useConfigState();
  const { colors, radius } = useTheme();
  const boot = getBuildGym(demo.gymId);
  const ready = status === 'ready';
  useDocumentHead({
    title: `${ready ? config.shortName : boot.name} Admin`,
    monogram: ready ? config.logo.monogram : boot.monogram,
    fill: ready ? colors.primary : boot.brandColor,
    ink: ready ? colors.onPrimary : boot.onBrandColor,
    themeColor: ready ? colors.bg : boot.brandColor,
    radius: radius.md,
  });
  return null;
}

function Boot() {
  const { status, config, error, retry, continueOffline, demo } = useConfigState();
  return (
    <ThemeProvider config={config}>
      <Head />
      {status === 'loading' ? (
        <Splash gymId={demo.gymId} />
      ) : status === 'error' ? (
        <ConfigErrorScreen message={error?.message} onRetry={retry} onOffline={continueOffline} />
      ) : (
        <FeatureProvider config={config}>
          <DemoSync />
          <RouterProvider router={router} />
        </FeatureProvider>
      )}
      {DemoPanel ? (
        <Suspense fallback={null}>
          <DemoPanel />
        </Suspense>
      ) : null}
    </ThemeProvider>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider>
        <Boot />
      </ConfigProvider>
    </QueryClientProvider>
  );
}
