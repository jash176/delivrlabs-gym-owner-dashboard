// Shared helpers for the Edge Functions: CORS, JSON replies, the service-role client and the caller.
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.121.0';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** Service-role client: bypasses RLS. The key exists only in the function's environment. */
export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** A client acting as the caller (their JWT), so RLS and auth.uid() apply. */
export function userClient(req: Request): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireUser(req: Request, admin: SupabaseClient): Promise<User> {
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) throw new HttpError(401, 'Sign in first');
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) throw new HttpError(401, 'Your session has expired. Sign in again.');
  return data.user;
}

export async function isPlatformAdmin(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await admin.from('platform_admins').select('user_id').eq('user_id', userId).maybeSingle();
  return !!data;
}

/** Wraps a handler with CORS preflight and error → JSON mapping. */
export function serve(handler: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    try {
      return await handler(req);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      const message = e instanceof Error ? e.message : String(e);
      console.error(message);
      return json({ error: message }, 400);
    }
  });
}

/**
 * Invite someone by email, or attach an existing account. Returns their user id and whether an
 * email went out. Existing users get a "set password" (recovery) link instead of an invite.
 */
export async function inviteUser(admin: SupabaseClient, email: string, fullName: string, redirectTo: string): Promise<{ userId: string; sent: 'invite' | 'reset' }> {
  const clean = email.trim().toLowerCase();
  // Look the account up in auth itself: a profile's email is not proof of who owns the address.
  const { data: existingId, error: lookupError } = await admin.rpc('auth_user_id_by_email', { p_email: clean });
  if (lookupError) throw new Error(lookupError.message);
  if (existingId) {
    // An account that belongs to no gym and isn't a platform admin may have been registered by
    // someone else ahead of the invite. Replace it with a fresh invite, so only the mailbox owner
    // can set the password; nothing is lost because it has no memberships.
    const [{ count: staffRows }, { count: adminRows }] = await Promise.all([
      admin.from('gym_staff').select('user_id', { count: 'exact', head: true }).eq('user_id', existingId),
      admin.from('platform_admins').select('user_id', { count: 'exact', head: true }).eq('user_id', existingId),
    ]);
    if (!staffRows && !adminRows) {
      const { error: delError } = await admin.auth.admin.deleteUser(existingId as string);
      if (delError) throw new Error(delError.message);
      return inviteUser(admin, email, fullName, redirectTo);
    }
    const { error } = await admin.auth.resetPasswordForEmail(clean, { redirectTo });
    if (error) throw new Error(`Couldn’t email ${clean}: ${error.message}`);
    return { userId: existingId as string, sent: 'reset' };
  }
  const { data, error } = await admin.auth.admin.inviteUserByEmail(clean, { data: { full_name: fullName }, redirectTo });
  if (error || !data.user) throw new Error(`Couldn’t invite ${clean}: ${error?.message ?? 'unknown error'}`);
  await admin.from('profiles').upsert({ user_id: data.user.id, full_name: fullName, email: clean });
  return { userId: data.user.id, sent: 'invite' };
}
