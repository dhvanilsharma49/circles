// Connect a person's Google Health account to their Circles account.
//   POST /google-oauth {action:"start", tz}      (signed in) → { url } to open
//   GET  /google-oauth/callback                  Google redirects here; stores the refresh token, returns to the app
//   POST /google-oauth {action:"disconnect"}     revokes and forgets the connection
// Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SITE_URL (where to send people afterwards).
import { admin, CORS, json, REDIRECT_URI, SCOPES, userFromRequest } from '../_shared/google.ts';

const STATE_TTL_MS = 15 * 60 * 1000;
const site = () => Deno.env.get('SITE_URL') || 'http://127.0.0.1:8788/';
const back = (status: string) => Response.redirect(`${site()}#/circle?google=${encodeURIComponent(status)}`, 302);
const validTz = (tz: unknown) => { try { new Intl.DateTimeFormat('en', { timeZone: String(tz) }); return String(tz); } catch { return 'UTC'; } };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  const db = admin();

  if (req.method === 'GET' && url.pathname.endsWith('/callback')) {
    const state = url.searchParams.get('state') ?? '', code = url.searchParams.get('code');
    if (url.searchParams.get('error')) return back(url.searchParams.get('error')!);
    const { data: row } = await db.from('oauth_states').delete().eq('state', state).select().maybeSingle();
    if (!row || !code || Date.now() - Date.parse(row.created_at) > STATE_TTL_MS) return back('expired');

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: Deno.env.get('GOOGLE_CLIENT_ID')!, client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!, redirect_uri: REDIRECT_URI, grant_type: 'authorization_code' }),
    });
    const tok = await res.json().catch(() => ({}));
    if (!res.ok || !tok.refresh_token) { console.error('token exchange failed', tok.error); return back('failed'); }
    const granted: string = tok.scope ?? '';
    const { error } = await db.from('google_connections').upsert({
      user_id: row.user_id, refresh_token: tok.refresh_token, scopes: granted, tz: row.tz,
      connected_at: new Date().toISOString(), last_error: null, backfilled_to: null,
      refresh_expires_at: tok.refresh_token_expires_in ? new Date(Date.now() + tok.refresh_token_expires_in * 1000).toISOString() : null,
    });
    if (error) { console.error(error.message); return back('failed'); }

    // First import in the background, for this person only.
    const kick = fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/google-sync`, {
      method: 'POST', headers: { 'x-sync-key': (await db.rpc('sync_key')).data ?? '', 'content-type': 'application/json' }, body: JSON.stringify({ user: row.user_id }),
    }).catch(e => console.error('initial sync', e));
    // @ts-ignore EdgeRuntime is provided by Supabase
    globalThis.EdgeRuntime?.waitUntil?.(kick);
    return back(SCOPES.every(s => granted.includes(s)) ? 'connected' : 'partial');
  }

  if (req.method !== 'POST') return json({ error: 'Not found' }, 404);
  const user = await userFromRequest(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const body = await req.json().catch(() => ({}));

  if (body.action === 'start') {
    const state = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
    await db.from('oauth_states').delete().lt('created_at', new Date(Date.now() - STATE_TTL_MS).toISOString());
    const { error } = await db.from('oauth_states').insert({ state, user_id: user, tz: validTz(body.tz) });
    if (error) return json({ error: error.message }, 500);
    const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    auth.search = new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_CLIENT_ID')!, redirect_uri: REDIRECT_URI, response_type: 'code',
      access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', scope: SCOPES.join(' '), state,
    }).toString();
    return json({ url: auth.toString() });
  }

  if (body.action === 'disconnect') {
    const { data } = await db.from('google_connections').select('refresh_token').eq('user_id', user).maybeSingle();
    if (data) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(data.refresh_token)}`, { method: 'POST' }).catch(() => {});
    await db.from('google_connections').delete().eq('user_id', user);
    return json({ ok: true });
  }
  return json({ error: 'Unknown action' }, 400);
});
