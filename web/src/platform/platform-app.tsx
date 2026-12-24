/**
 * The platform admin, served on admin.<domain> (or any host with ?platform). Only users in
 * `platform_admins` get past the sign-in. It has its own small shell and reuses the UI kit.
 */
import { LayoutGrid, LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { createBrowserRouter, Link, Navigate, Outlet, RouterProvider, useLocation, useNavigate } from 'react-router';

import type { GymConfig } from '@shared/config/gym-config.types';
import { FALLBACK_CONFIG } from '@shared/config/gyms';

import { AuthProvider, useAuth } from '@/app/auth-context';
import { useDocumentHead } from '@/app/document-head';
import { leavePlatform } from '@/app/config-context';
import { tenancyMode } from '@/app/resolve-gym';
import { ThemeProvider, useTheme } from '@/app/theme-provider';
import { Button } from '@/components/ui/button';
import { LoginPage, NoAccessScreen, SetPasswordPage } from '@/routes/auth-pages';
import { NotFound, RouteError } from '@/routes/not-found';

import { GymDetailPage } from './gym-detail';
import { GymsPage } from './gyms-list';
import { NewGymPage } from './gym-new';
import styles from './platform.module.css';

const PLATFORM_CONFIG: GymConfig = { ...FALLBACK_CONFIG, id: 'platform', name: 'Gym Admin', shortName: 'Platform', logo: { monogram: 'GA' }, featureOverrides: {} };
const BRAND = { name: 'Gym Admin Platform', monogram: 'GA', subtitle: 'For the team that sets up gyms' };

function Head() {
  const { colors, radius } = useTheme();
  useDocumentHead({ title: 'Platform · Gym Admin', monogram: 'GA', fill: colors.primary, ink: colors.onPrimary, themeColor: colors.bg, radius: radius.md });
  return null;
}

/** Signed in and a platform admin, or out. Staff of a gym who land here see "no access". */
function RequirePlatformAdmin({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === 'loading') return null;
  if (auth.status === 'signed-out') return <Navigate to={`/login?platform&next=${encodeURIComponent(location.pathname)}`} replace />;
  if (auth.needsPassword) return <Navigate to="/set-password?platform" replace />;
  if (!auth.isPlatformAdmin) return <NoAccessScreen />;
  return <>{children}</>;
}

function Shell() {
  const auth = useAuth();
  const navigate = useNavigate();
  return (
    <div className={styles.shell}>
      <header className={styles.top}>
        <Link to="/" className={styles.brand}>
          <span className={styles.mark} aria-hidden>
            GA
          </span>
          Platform
        </Link>
        <span className={styles.spacer} />
        <span className={styles.who}>{auth.profile?.email}</span>
        {tenancyMode() === 'login' ? (
          <Button
            size="sm"
            variant="ghost"
            icon={LayoutGrid}
            onClick={() => {
              leavePlatform();
              window.location.assign('/');
            }}>
            Gyms
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          icon={LogOut}
          onClick={() =>
            void auth.signOut().then(() => {
              if (tenancyMode() === 'login') {
                leavePlatform();
                window.location.assign('/login');
              } else navigate('/login?platform', { replace: true });
            })
          }>
          Sign out
        </Button>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}

const router = createBrowserRouter([
  { path: 'login', element: <LoginPage brand={BRAND} title="Platform sign in" />, errorElement: <RouteError /> },
  { path: 'set-password', element: <SetPasswordPage brand={BRAND} />, errorElement: <RouteError /> },
  {
    element: (
      <RequirePlatformAdmin>
        <Shell />
      </RequirePlatformAdmin>
    ),
    errorElement: <RouteError />,
    children: [
      { index: true, element: <GymsPage /> },
      { path: 'gyms/new', element: <NewGymPage /> },
      { path: 'gyms/:id', element: <GymDetailPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default function PlatformApp() {
  return (
    <ThemeProvider config={PLATFORM_CONFIG}>
      <Head />
      <AuthProvider gymId={null}>
        <RouterProvider router={router} />
      </AuthProvider>
    </ThemeProvider>
  );
}
