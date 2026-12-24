/**
 * Login-based tenancy (VITE_TENANCY=login): one shared address. Sign in once; the app finds the
 * gyms you work at and opens yours, in its own colours. Several gyms (or a platform admin) get a picker.
 */
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, LogOut, ShieldCheck } from 'lucide-react';
import { createContext, useContext, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router';

import { pickOn } from '@shared/theme/build-theme';

import { must, supabase } from '@/data/supabase-client';
import { Button } from '@/components/ui/button';
import { AuthCard, LoginPage, SetPasswordPage } from '@/routes/auth-pages';
import { RouteError } from '@/routes/not-found';

import { useAuth } from './auth-context';
import { NEUTRAL_BRAND, NEUTRAL_CONFIG } from './neutral-config';
import { ThemeProvider } from './theme-provider';
import styles from './workspaces.module.css';

export type Workspace = { slug: string; name: string; monogram: string; primaryColor: string; role: 'owner' | 'front_desk' | 'admin' };

/** Gyms this user works at (active ones; RLS hides suspended gyms). Platform admins also see every gym. */
async function listWorkspaces(userId: string, isPlatformAdmin: boolean): Promise<Workspace[]> {
  const db = supabase();
  const staff = must(await db.from('gym_staff').select('role, gyms!inner(slug, name, monogram, primary_color, status)').eq('user_id', userId)) ?? [];
  const out = new Map<string, Workspace>();
  for (const s of staff) {
    const g = s.gyms as unknown as { slug: string; name: string; monogram: string; primary_color: string; status: string };
    if (g.status === 'active') out.set(g.slug, { slug: g.slug, name: g.name, monogram: g.monogram, primaryColor: g.primary_color, role: s.role as Workspace['role'] });
  }
  if (isPlatformAdmin) {
    for (const g of must(await db.from('gyms').select('slug, name, monogram, primary_color, status').eq('status', 'active').order('name')) ?? [])
      if (!out.has(g.slug)) out.set(g.slug, { slug: g.slug, name: g.name, monogram: g.monogram, primaryColor: g.primary_color, role: 'admin' });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const choiceKey = (userId: string) => `gym-admin:active-gym:${userId}`;
const readChoice = (userId: string) => {
  try {
    return window.localStorage.getItem(choiceKey(userId));
  } catch {
    return null;
  }
};
const writeChoice = (userId: string, slug: string | null) => {
  try {
    if (slug) window.localStorage.setItem(choiceKey(userId), slug);
    else window.localStorage.removeItem(choiceKey(userId));
  } catch {
    /* storage unavailable: the picker shows again next time */
  }
};

type Switcher = { workspaces: Workspace[]; current: string; switchGym: () => void };
const SwitcherContext = createContext<Switcher | null>(null);
/** In login-based tenancy: the user's gyms and a way back to the picker. Null otherwise. */
export const useGymSwitcher = () => useContext(SwitcherContext);

const ROLE = { owner: 'Owner', front_desk: 'Front desk', admin: 'Platform admin (view only)' } as const;

function Neutral({ children }: { children: ReactNode }) {
  return <ThemeProvider config={NEUTRAL_CONFIG}>{children}</ThemeProvider>;
}

function SendToLogin() {
  const location = useLocation();
  const next = location.pathname === '/' ? '' : `?next=${encodeURIComponent(location.pathname + location.search)}`;
  return <Navigate to={`/login${next}`} replace />;
}

/** Signed out (or choosing a password): the shared, unbranded sign-in. */
function createAuthRouter() {
  return createBrowserRouter([
    { path: 'login', element: <LoginPage brand={NEUTRAL_BRAND} />, errorElement: <RouteError /> },
    { path: 'set-password', element: <SetPasswordPage brand={NEUTRAL_BRAND} />, errorElement: <RouteError /> },
    { path: '*', element: <SendToLogin /> },
  ]);
}

function SignedOut() {
  const [router] = useState(createAuthRouter);
  return <RouterProvider router={router} />;
}

function Picker({ workspaces, isPlatformAdmin, onPick }: { workspaces: Workspace[]; isPlatformAdmin: boolean; onPick: (slug: string) => void }) {
  const auth = useAuth();
  return (
    <AuthCard brand={{ ...NEUTRAL_BRAND, subtitle: auth.profile?.email ?? '' }}>
      <div>
        <h1 className="title1">{workspaces.length ? 'Choose a gym' : 'No gym on this account yet'}</h1>
        <p className="bodySm muted" style={{ marginTop: 4 }}>
          {workspaces.length ? 'You can switch later from your account menu.' : 'Ask your gym’s owner to add you, or contact your account manager.'}
        </p>
      </div>
      <div className={styles.list}>
        {workspaces.map((w) => (
          <button key={w.slug} type="button" className={styles.item} onClick={() => onPick(w.slug)}>
            <span className={styles.mark} style={{ background: w.primaryColor, color: pickOn(w.primaryColor).on } as CSSProperties} aria-hidden>
              {w.monogram}
            </span>
            <span className={styles.text}>
              <span className="label">{w.name}</span>
              <span className="labelSm muted">{ROLE[w.role]}</span>
            </span>
            <ChevronRight size={16} aria-hidden />
          </button>
        ))}
        {isPlatformAdmin ? (
          <button type="button" className={styles.item} onClick={() => window.location.assign('/?platform')}>
            <span className={styles.mark} aria-hidden>
              <ShieldCheck size={18} />
            </span>
            <span className={styles.text}>
              <span className="label">Platform admin</span>
              <span className="labelSm muted">Set up and manage gyms</span>
            </span>
            <ChevronRight size={16} aria-hidden />
          </button>
        ) : null}
      </div>
      <Button variant="ghost" icon={LogOut} onClick={() => void auth.signOut()}>
        Sign out
      </Button>
    </AuthCard>
  );
}

/**
 * The gate for the shared address: sign in → pick (or auto-open) a gym → that gym's app, which
 * `renderGym` draws with the gym's own config and colours.
 */
export function AccountGate({ renderGym }: { renderGym: (slug: string) => ReactNode }) {
  const auth = useAuth();
  const userId = auth.status === 'signed-in' ? auth.userId : null;
  const q = useQuery({
    queryKey: ['account', 'workspaces', userId, auth.isPlatformAdmin],
    queryFn: () => listWorkspaces(userId!, auth.isPlatformAdmin),
    enabled: !!userId,
  });
  const [picked, setPicked] = useState<string | null>(null);

  const workspaces = q.data;
  const current = useMemo(() => {
    if (!userId || !workspaces) return null;
    const ok = (slug: string | null) => (slug && workspaces.some((w) => w.slug === slug) ? slug : null);
    const open = new URLSearchParams(window.location.search).get('open');
    const own = workspaces.filter((w) => w.role !== 'admin');
    return ok(picked) ?? ok(open) ?? ok(readChoice(userId)) ?? (own.length === 1 && !auth.isPlatformAdmin ? own[0].slug : null);
  }, [userId, workspaces, picked, auth.isPlatformAdmin]);

  if (auth.status === 'loading' || (userId && q.status === 'pending')) return <Neutral>{null}</Neutral>;
  if (auth.status === 'signed-out' || auth.needsPassword)
    return (
      <Neutral>
        <SignedOut />
      </Neutral>
    );
  if (q.status === 'error')
    return (
      <Neutral>
        <AuthCard brand={NEUTRAL_BRAND}>
          <p className="bodySm">Couldn’t load your gyms. Check your connection and reload.</p>
        </AuthCard>
      </Neutral>
    );
  if (!current)
    return (
      <Neutral>
        <Picker
          workspaces={workspaces ?? []}
          isPlatformAdmin={auth.isPlatformAdmin}
          onPick={(slug) => {
            writeChoice(userId!, slug);
            setPicked(slug);
          }}
        />
      </Neutral>
    );

  writeChoice(userId!, current);
  const switcher: Switcher = {
    workspaces: workspaces ?? [],
    current,
    switchGym: () => {
      writeChoice(userId!, null);
      window.location.assign('/');
    },
  };
  return (
    <SwitcherContext.Provider value={switcher}>
      {/* Keyed by gym so switching starts the gym app fresh. */}
      <div key={current} style={{ display: 'contents' }}>
        {renderGym(current)}
      </div>
    </SwitcherContext.Provider>
  );
}
