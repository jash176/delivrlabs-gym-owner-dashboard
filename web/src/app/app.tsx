import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { RouterProvider } from 'react-router';

import type { GymConfig } from '@shared/config/gym-config.types';

import { bootIdentity, ConfigErrorScreen, Splash } from '@/components/layout/boot-screens';
import { GymUnavailableError } from '@/data/gym-config-source';
import { isSupabase } from '@/data/source';
import { FeatureProvider } from '@/features/feature-context';
import { useDemoSync } from '@/hooks/use-data';
import { GymUnavailableScreen } from '@/routes/auth-pages';

import { AuthProvider, useAuth } from './auth-context';
import { ConfigProvider, currentTenant, useConfigState } from './config-context';
import { useDocumentHead } from './document-head';
import { queryClient } from './query-client';
import { NEUTRAL_CONFIG } from './neutral-config';
import { createGymRouter } from './router';
import { AccountGate } from './workspaces';
import { getPublicReceipt } from '@/data/remote-writes';
import { ThemeProvider, useTheme } from './theme-provider';

/** Demo controls ship only in dev or with VITE_DEMO=1, and never with real data; the import is dropped from production bundles otherwise. */
// The condition is written inline (not via DEMO_ENABLED) so the bundler can drop the import statically.
const DemoPanel =
  (import.meta.env.DEV || import.meta.env.VITE_DEMO === '1') && import.meta.env.VITE_DATA_SOURCE !== 'supabase'
    ? lazy(() => import('@/components/demo/demo-panel'))
    : null;

/** The platform admin (admin.<domain>), loaded only there. */
const PlatformApp = lazy(() => import('@/platform/platform-app'));

function DemoSync() {
  useDemoSync();
  return null;
}

function Head() {
  const { status, config, demo } = useConfigState();
  const { colors, radius } = useTheme();
  const boot = bootIdentity(demo.gymId);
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

/** Features for this gym, narrowed for front-desk staff. */
function RoleFeatures({ config, children }: { config: GymConfig; children: ReactNode }) {
  const { role } = useAuth();
  return (
    <FeatureProvider config={config} role={role ?? 'owner'}>
      {children}
    </FeatureProvider>
  );
}

function GymRouter() {
  const [router] = useState(createGymRouter);
  return <RouterProvider router={router} />;
}

function Boot() {
  const { status, config, error, retry, continueOffline, demo } = useConfigState();
  return (
    <ThemeProvider config={config}>
      <Head />
      {status === 'loading' ? (
        <Splash gymId={demo.gymId} />
      ) : status === 'error' ? (
        error instanceof GymUnavailableError ? (
          <GymUnavailableScreen />
        ) : (
          <ConfigErrorScreen message={error?.message} onRetry={retry} onOffline={continueOffline} />
        )
      ) : (
        <AuthProvider gymId={demo.gymId}>
          <RoleFeatures config={config}>
            {isSupabase() ? null : <DemoSync />}
            <GymRouter />
          </RoleFeatures>
        </AuthProvider>
      )}
      {DemoPanel ? (
        <Suspense fallback={null}>
          <DemoPanel />
        </Suspense>
      ) : null}
    </ThemeProvider>
  );
}

const gymApp = (slug?: string) => (
  <ConfigProvider gymId={slug}>
    <Boot />
  </ConfigProvider>
);

/** A public receipt on the shared address: the receipt names its gym, which themes the page. */
function ReceiptGate({ token }: { token: string }) {
  const q = useQuery({ queryKey: ['public-receipt-gym', token], queryFn: () => getPublicReceipt(token) });
  if (q.status === 'pending') return <ThemeProvider config={NEUTRAL_CONFIG}>{null}</ThemeProvider>;
  if (!q.data)
    return (
      <ThemeProvider config={NEUTRAL_CONFIG}>
        <GymUnavailableScreen />
      </ThemeProvider>
    );
  return gymApp(q.data.gym.slug);
}

export function App() {
  const tenant = currentTenant();
  return (
    <QueryClientProvider client={queryClient}>
      {tenant.kind === 'platform' ? (
        <Suspense fallback={null}>
          <PlatformApp />
        </Suspense>
      ) : tenant.kind === 'account' ? (
        <AuthProvider gymId={null}>
          <AccountGate renderGym={gymApp} />
        </AuthProvider>
      ) : tenant.kind === 'receipt' ? (
        <ReceiptGate token={tenant.token} />
      ) : (
        gymApp()
      )}
    </QueryClientProvider>
  );
}
