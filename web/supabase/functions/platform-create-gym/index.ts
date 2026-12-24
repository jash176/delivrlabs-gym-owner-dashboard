// Platform admin: create a gym (gym, plans, lead form and receipt counter in one transaction),
// then invite its owner. Only users in platform_admins may call it.
import { adminClient, HttpError, inviteUser, isPlatformAdmin, json, requireUser, serve } from '../_shared/http.ts';

type Body = {
  gym: Record<string, unknown> & { slug: string; name: string };
  owner: { name: string; email: string };
  /** Where the invite link lands: https://<slug>.<domain>/set-password */
  redirectTo: string;
};

serve(async (req) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!(await isPlatformAdmin(admin, user.id))) throw new HttpError(403, 'Platform admins only');

  const body = (await req.json()) as Body;
  if (!body?.gym?.slug || !body.gym.name) throw new HttpError(400, 'Name and web address are required');
  if (!body.owner?.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.owner.email)) throw new HttpError(400, 'Enter the owner’s email');

  const { data: gymId, error } = await admin.rpc('platform_create_gym', { p: body.gym });
  if (error) throw new HttpError(400, error.message);

  // The gym exists from here on. If the invite fails, the platform can resend it from the gym page.
  try {
    const invited = await inviteUser(admin, body.owner.email, body.owner.name.trim(), body.redirectTo);
    const { error: staffError } = await admin.from('gym_staff').upsert({ gym_id: gymId, user_id: invited.userId, role: 'owner' });
    if (staffError) throw new Error(staffError.message);
    return json({ gymId, invite: invited.sent });
  } catch (e) {
    return json({ gymId, invite: 'failed', inviteError: e instanceof Error ? e.message : String(e) });
  }
});
