/**
 * Who is signed in, and what they may do in the current gym. With the Supabase source this is
 * the real session (email + password); with the mock source everyone is the demo owner.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { isSupabase } from '@/data/source';
import { supabase } from '@/data/supabase-client';
import { getOwnerProfile, type OwnerProfile } from '@/services/owner';

export type StaffRole = 'owner' | 'front_desk';

export type AuthValue = {
  status: 'loading' | 'signed-out' | 'signed-in';
  userId: string | null;
  profile: OwnerProfile | null;
  /** Role in the current gym; null when signed in but not on this gym's staff. */
  role: StaffRole | null;
  isPlatformAdmin: boolean;
  /** Arrived from an invite or password-reset email: ask for a new password. */
  needsPassword: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string, redirectTo: string) => Promise<void>;
  setPassword: (password: string) => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

const firstName = (name: string) => name.split(' ')[0] || name;

/** The demo: always signed in as the gym's owner. */
function MockAuthProvider({ gymId, children }: { gymId: string | null; children: ReactNode }) {
  const value = useMemo<AuthValue>(
    () => ({
      status: 'signed-in',
      userId: 'demo',
      profile: getOwnerProfile(gymId ?? ''),
      role: 'owner',
      isPlatformAdmin: true,
      needsPassword: false,
      signIn: async () => {},
      signOut: async () => {},
      sendPasswordReset: async () => {},
      setPassword: async () => {},
    }),
    [gymId],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

type Membership = { role: StaffRole | null; profile: OwnerProfile; isPlatformAdmin: boolean };

async function loadMembership(userId: string, email: string, gymSlug: string | null): Promise<Membership> {
  const db = supabase();
  const [profile, admin, staff] = await Promise.all([
    db.from('profiles').select('full_name, email').eq('user_id', userId).maybeSingle(),
    db.from('platform_admins').select('user_id').eq('user_id', userId).maybeSingle(),
    gymSlug
      ? db.from('gym_staff').select('role, gyms!inner(slug)').eq('user_id', userId).eq('gyms.slug', gymSlug).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const name = profile.data?.full_name || email.split('@')[0];
  return {
    role: (staff.data?.role as StaffRole | undefined) ?? null,
    profile: { name, firstName: firstName(name), email: profile.data?.email || email },
    isPlatformAdmin: !!admin.data,
  };
}

function SupabaseAuthProvider({ gymId, children }: { gymId: string | null; children: ReactNode }) {
  const [session, setSession] = useState<{ userId: string; email: string } | null | undefined>(undefined);
  const [membership, setMembership] = useState<(Membership & { userId: string }) | null>(null);
  const [needsPassword, setNeedsPassword] = useState(() => /type=(invite|recovery)/.test(window.location.hash));

  useEffect(() => {
    const auth = supabase().auth;
    void auth.getSession().then(({ data }) => setSession(data.session ? { userId: data.session.user.id, email: data.session.user.email ?? '' } : null));
    const { data } = auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setNeedsPassword(true);
      setSession(s ? { userId: s.user.id, email: s.user.email ?? '' } : null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.userId ?? null;
  const email = session?.email ?? '';
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void loadMembership(userId, email, gymId).then((m) => {
      if (live) setMembership({ ...m, userId });
    });
    return () => {
      live = false;
    };
  }, [userId, email, gymId]);

  const signIn = useCallback(async (e: string, password: string) => {
    const { error } = await supabase().auth.signInWithPassword({ email: e.trim(), password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'That email and password don’t match.' : error.message);
  }, []);
  const signOut = useCallback(async () => {
    await supabase().auth.signOut();
    setMembership(null);
  }, []);
  const sendPasswordReset = useCallback(async (e: string, redirectTo: string) => {
    const { error } = await supabase().auth.resetPasswordForEmail(e.trim(), { redirectTo });
    if (error) throw new Error(error.message);
  }, []);
  const setPassword = useCallback(async (password: string) => {
    const { error } = await supabase().auth.updateUser({ password });
    if (error) throw new Error(error.message);
    setNeedsPassword(false);
  }, []);

  const loadedFor = membership?.userId;
  const status: AuthValue['status'] =
    session === undefined || (session && loadedFor !== session.userId) ? 'loading' : session ? 'signed-in' : 'signed-out';
  const value: AuthValue = {
    status,
    userId,
    profile: status === 'signed-in' ? (membership?.profile ?? null) : null,
    role: status === 'signed-in' ? (membership?.role ?? null) : null,
    isPlatformAdmin: status === 'signed-in' && !!membership?.isPlatformAdmin,
    needsPassword,
    signIn,
    signOut,
    sendPasswordReset,
    setPassword,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** `gymId` is the current gym's slug, or null in the platform area. */
export function AuthProvider({ gymId, children }: { gymId: string | null; children: ReactNode }) {
  return isSupabase() ? <SupabaseAuthProvider gymId={gymId}>{children}</SupabaseAuthProvider> : <MockAuthProvider gymId={gymId}>{children}</MockAuthProvider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** True for the gym owner (and in the demo). Front-desk staff get a narrower app. */
export const useIsOwner = () => useAuth().role === 'owner';
