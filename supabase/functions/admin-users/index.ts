// Admin-only: delete a whole account (sign-in, profile, memberships, daily numbers, Google connection).
//   POST {action:"delete", user:"<uuid>"}  with an admin's session.
// Circles the person OWNS are deleted with them (members of those circles lose them). Admins cannot be deleted here.
import { admin, CORS, json, userFromRequest } from '../_shared/google.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const caller = await userFromRequest(req);
  if (!caller) return json({ error: 'Sign in first' }, 401);
  const db = admin();
  const { data: me } = await db.from('profiles').select('is_admin').eq('user_id', caller).maybeSingle();
  if (!me?.is_admin) return json({ error: 'Admins only' }, 403);

  const body = await req.json().catch(() => ({}));
  if (body.action !== 'delete' || !/^[0-9a-f-]{36}$/.test(body.user ?? '')) return json({ error: 'Bad request' }, 400);
  const target: string = body.user;
  if (target === caller) return json({ error: 'You cannot delete your own account here' }, 400);
  const { data: t } = await db.from('profiles').select('is_admin,display_name').eq('user_id', target).maybeSingle();
  if (t?.is_admin) return json({ error: 'Admin accounts cannot be deleted from the app' }, 400);

  // Revoke their Google access first, so the grant does not outlive the account.
  const { data: g } = await db.from('google_connections').select('refresh_token').eq('user_id', target).maybeSingle();
  if (g) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(g.refresh_token)}`, { method: 'POST' }).catch(() => {});

  const { error } = await db.auth.admin.deleteUser(target);   // cascades to every table
  if (error) return json({ error: error.message }, 500);
  console.log('admin deleted an account', { by: caller.slice(0, 8), target: target.slice(0, 8) });
  return json({ ok: true, name: t?.display_name ?? null });
});
