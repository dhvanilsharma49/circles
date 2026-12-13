// Shared helpers for the Google Health API (v4) and server-side Supabase access.
import { createClient } from 'npm:@supabase/supabase-js@2';

export const HEALTH = 'https://health.googleapis.com/v4/users/me/dataTypes';
// Least privilege: steps, active minutes and calories, and sleep. No heart rate or body metrics.
export const SCOPES = [
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
  'https://www.googleapis.com/auth/googlehealth.sleep.readonly',
];
export const REDIRECT_URI = `${Deno.env.get('SUPABASE_URL')}/functions/v1/google-oauth/callback`;

export function serverKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? ''; } catch { return ''; }
}
export const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, serverKey(), { auth: { persistSession: false } });

export const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-sync-key',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS } });

export function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length || x.length === 0) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

export async function userFromRequest(req: Request): Promise<string | null> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token || token.startsWith('sb_')) return null;
  const { data, error } = await admin().auth.getUser(token);
  return error || !data.user ? null : data.user.id;
}

export class ReconnectRequired extends Error {}

export async function accessToken(refreshToken: string): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_CLIENT_ID')!, client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!,
      refresh_token: refreshToken, grant_type: 'refresh_token',
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (body.error === 'invalid_grant') throw new ReconnectRequired('Google connection expired or was revoked');
  if (!res.ok || !body.access_token) throw new Error(`Token refresh failed: ${body.error ?? res.status}`);
  return body.access_token;
}

export async function healthFetch(token: string, url: string, init: RequestInit = {}): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { ...init, headers: { authorization: `Bearer ${token}`, accept: 'application/json', ...(init.body ? { 'content-type': 'application/json' } : {}) } });
    if (res.ok) return res.json();
    if (![429, 500, 503, 504].includes(res.status) || attempt >= 4) {
      const text = await res.text();
      const err = new Error(`Health API ${res.status}: ${text.slice(0, 300)}`) as Error & { status: number };
      err.status = res.status;
      if (res.status === 401) throw new ReconnectRequired('Google rejected the access token');
      throw err;
    }
    await new Promise(r => setTimeout(r, 500 * 2 ** attempt + Math.random() * 400));
  }
}

export async function allPages(token: string, build: (pageToken?: string) => string, key = 'dataPoints'): Promise<any[]> {
  const out: any[] = [];
  let page: string | undefined;
  do {
    const body = await healthFetch(token, build(page));
    out.push(...(body[key] ?? []));
    page = body.nextPageToken || undefined;
  } while (page);
  return out;
}
