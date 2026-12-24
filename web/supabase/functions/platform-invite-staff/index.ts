// Add someone to a gym's staff and email them a link to set their password. Also "resend invite".
// Platform admins may add owners or front desk to any gym; a gym's owner may add front desk to theirs.
import { adminClient, HttpError, inviteUser, isPlatformAdmin, json, requireUser, serve } from '../_shared/http.ts';

type Body = { gymId: string; email: string; name: string; role: 'owner' | 'front_desk'; redirectTo: string };

serve(async (req) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  const body = (await req.json()) as Body;
  if (!body?.gymId || !body.email) throw new HttpError(400, 'Gym and email are required');
  if (body.role !== 'owner' && body.role !== 'front_desk') throw new HttpError(400, 'Unknown role');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email)) throw new HttpError(400, 'Enter a valid email');

  const platform = await isPlatformAdmin(admin, user.id);
  const { data: gym } = await admin.from('gyms').select('id, status').eq('id', body.gymId).maybeSingle();
  if (!gym) throw new HttpError(404, 'Gym not found');
  if (!platform) {
    const { data: me } = await admin.from('gym_staff').select('role').eq('gym_id', body.gymId).eq('user_id', user.id).maybeSingle();
    if (me?.role !== 'owner' || body.role !== 'front_desk') throw new HttpError(403, 'Only the gym owner can add front-desk staff');
    if (gym.status !== 'active') throw new HttpError(403, 'This gym isn’t active');
    // An owner adds new front-desk people; they can't change the role of someone already on the staff.
    const { data: existing } = await admin.rpc('auth_user_id_by_email', { p_email: body.email });
    if (existing) {
      const { count } = await admin.from('gym_staff').select('user_id', { count: 'exact', head: true }).eq('gym_id', body.gymId).eq('user_id', existing);
      if (count) throw new HttpError(409, 'This person is already on your staff');
    }
  }

  const invited = await inviteUser(admin, body.email, (body.name ?? '').trim(), body.redirectTo);
  // Platform admins may set or change a role; owners only ever add (never overwrite) a row.
  const { error } = platform
    ? await admin.from('gym_staff').upsert({ gym_id: body.gymId, user_id: invited.userId, role: body.role })
    : await admin.from('gym_staff').upsert({ gym_id: body.gymId, user_id: invited.userId, role: 'front_desk' }, { onConflict: 'gym_id,user_id', ignoreDuplicates: true });
  if (error) throw new HttpError(400, error.message);
  return json({ userId: invited.userId, invite: invited.sent });
});
