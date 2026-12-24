/**
 * Sign in, forgot password, set password (the landing page for invite and reset emails), and the
 * screens for "no access" and "gym not available". All wear the gym's own branding.
 */
import { KeyRound, LogIn, LogOut, ShieldOff, Store } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';

import { useAuth } from '@/app/auth-context';
import { useMaybeGym } from '@/app/config-context';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/inputs';

import styles from './auth.module.css';

function Brand({ name, monogram, subtitle }: { name: string; monogram: string; subtitle?: string }) {
  return (
    <div className={styles.brand}>
      <span className={styles.mark} aria-hidden>
        {monogram}
      </span>
      <div>
        <p className={styles.brandName}>{name}</p>
        {subtitle ? <p className="bodySm muted">{subtitle}</p> : null}
      </div>
    </div>
  );
}

export function AuthCard({ brand, inline, children }: { brand?: { name: string; monogram: string; subtitle?: string }; inline?: boolean; children: ReactNode }) {
  // The platform area has no gym config; its screens pass their own brand.
  const gym = useMaybeGym();
  const Wrapper = inline ? 'div' : 'main';
  const b = brand ?? { name: gym?.name ?? 'Gym admin', monogram: gym?.logo.monogram ?? 'G', subtitle: 'Admin' };
  return (
    // Inline it sits inside the shell's <main>, so it can't be another <main>.
    <Wrapper className={inline ? `${styles.page} ${styles.inline}` : styles.page}>
      <div className={styles.card}>
        <Brand {...b} />
        {children}
      </div>
    </Wrapper>
  );
}


const safeNext = (next: string | null) => (next && next.startsWith('/') && !next.startsWith('//') ? next : '/');

export function LoginPage({ brand, title = 'Sign in' }: { brand?: { name: string; monogram: string; subtitle?: string }; title?: string }) {
  const auth = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'signin' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const next = safeNext(params.get('next'));

  if (auth.status === 'signed-in' && !auth.needsPassword) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signin') {
        await auth.signIn(email, password);
        navigate(next, { replace: true });
      } else {
        await auth.sendPasswordReset(email, `${window.location.origin}/set-password`);
        setSent(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard brand={brand}>
      <div>
        <h1 className="title1">{mode === 'signin' ? title : 'Reset your password'}</h1>
        <p className="bodySm muted" style={{ marginTop: 4 }}>
          {mode === 'signin' ? 'Use the email your gym’s account was set up with.' : 'We’ll email you a link to set a new password.'}
        </p>
      </div>
      <form className={styles.form} onSubmit={submit} noValidate>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {sent ? (
          <p className={styles.notice} role="status">
            If that email has an account, a reset link is on its way.
          </p>
        ) : null}
        <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        {mode === 'signin' ? (
          <TextField label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        ) : null}
        <Button type="submit" variant="primary" icon={mode === 'signin' ? LogIn : KeyRound} block disabled={busy || !email || (mode === 'signin' && !password)}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Send reset link'}
        </Button>
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => {
            setMode(mode === 'signin' ? 'forgot' : 'signin');
            setError(null);
            setSent(false);
          }}>
          {mode === 'signin' ? 'Forgot password?' : 'Back to sign in'}
        </button>
      </form>
    </AuthCard>
  );
}

/** Landing page for invite and reset links: the link signs the user in; they choose a password. */
export function SetPasswordPage({ brand }: { brand?: { name: string; monogram: string; subtitle?: string } }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (auth.status === 'loading') return <AuthCard brand={brand}>{<p className="bodySm muted">Checking your link…</p>}</AuthCard>;
  if (auth.status === 'signed-out')
    return (
      <AuthCard brand={brand}>
        <div>
          <h1 className="title1">This link has expired</h1>
          <p className="bodySm muted" style={{ marginTop: 4 }}>
            Invite and reset links work once and expire after a while. Ask for a new one, or reset your password from the sign-in page.
          </p>
        </div>
        <Button variant="primary" icon={LogIn} onClick={() => navigate('/login', { replace: true })}>
          Go to sign in
        </Button>
      </AuthCard>
    );

  const tooShort = password.length > 0 && password.length < 8;
  const mismatch = confirm.length > 0 && confirm !== password;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8 || password !== confirm) return;
    setBusy(true);
    setError(null);
    try {
      await auth.setPassword(password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t save your password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard brand={brand}>
      <div>
        <h1 className="title1">Choose a password</h1>
        <p className="bodySm muted" style={{ marginTop: 4 }}>
          Signed in as {auth.profile?.email}. You’ll use this password to sign in from now on.
        </p>
      </div>
      <form className={styles.form} onSubmit={submit} noValidate>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <TextField label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={tooShort ? 'At least 8 characters' : undefined} autoFocus />
        <TextField label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={mismatch ? 'The passwords don’t match' : undefined} />
        <Button type="submit" variant="primary" icon={KeyRound} block disabled={busy || password.length < 8 || password !== confirm}>
          {busy ? 'Saving…' : 'Save password'}
        </Button>
      </form>
    </AuthCard>
  );
}

/** Signed in, but not on this gym's staff (or a front-desk user on an owner-only page). */
export function NoAccessScreen({ reason = 'gym' }: { reason?: 'gym' | 'owner' }) {
  const auth = useAuth();
  const navigate = useNavigate();
  return (
    // Inside the app shell for an owner-only page; full screen when the whole gym is off limits.
    <AuthCard inline={reason === 'owner'}>
      <div className={`${styles.form} ${styles.center}`}>
        <span className={styles.icon} aria-hidden>
          <ShieldOff size={24} />
        </span>
        <h1 className="title1">{reason === 'owner' ? 'Only the owner can open this' : 'You don’t have access to this gym'}</h1>
        <p className="bodySm muted">
          {reason === 'owner'
            ? 'Ask the gym owner if you need something changed here.'
            : `You’re signed in as ${auth.profile?.email ?? 'someone else'}. If you work here, ask the owner to add you.`}
        </p>
        <div className={styles.actions}>
          {reason === 'owner' ? (
            <Button variant="primary" onClick={() => navigate('/')}>
              Back to dashboard
            </Button>
          ) : (
            <Button icon={LogOut} onClick={() => void auth.signOut()}>
              Sign out
            </Button>
          )}
        </div>
      </div>
    </AuthCard>
  );
}

/** Unknown or suspended gym. Shown instead of the app (and its login). */
export function GymUnavailableScreen() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={`${styles.form} ${styles.center}`}>
          <span className={styles.icon} aria-hidden>
            <Store size={24} />
          </span>
          <h1 className="title1">This gym isn’t available</h1>
          <p className="bodySm muted">The address may be wrong, or the gym’s account is paused. If this is your gym, contact your account manager.</p>
        </div>
      </div>
    </main>
  );
}

/** Route guard for the admin app: a session and staff membership of this gym (platform admins may look). */
export function RequireStaff({ children, ownerOnly = false }: { children: ReactNode; ownerOnly?: boolean }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === 'loading') return null;
  if (auth.status === 'signed-out') return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (auth.needsPassword) return <Navigate to="/set-password" replace />;
  if (!auth.role && !auth.isPlatformAdmin) return <NoAccessScreen />;
  if (ownerOnly && auth.role !== 'owner' && !auth.isPlatformAdmin) return <NoAccessScreen reason="owner" />;
  return <>{children}</>;
}
