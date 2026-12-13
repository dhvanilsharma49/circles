// Receives a person's daily numbers from an Apple Shortcut, Health Auto Export, or Vitals.
//   POST  x-upload-key: cu_…   body: { "date": "2026-12-13", "steps": 9120, "active": 41, "kcal": 560, "sleep": 442 }
//         or { "days": [ { "date": …, … }, … ] }  (up to 120 days)
// The key identifies the person (only its hash is stored). Fields are optional; missing ones are left unchanged.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'x-upload-key, content-type' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'content-type': 'application/json' } });
const num = (v: unknown, max: number) => { if (v == null || v === '') return undefined; const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined; };

async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const key = req.headers.get('x-upload-key') ?? '';
  if (!/^cu_[0-9a-f]{48}$/.test(key)) return json({ error: 'Missing or malformed upload key' }, 401);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: owner } = await db.from('upload_keys').select('user_id').eq('key_hash', await sha256(key)).maybeSingle();
  if (!owner) return json({ error: 'Unknown upload key' }, 401);

  const body = await req.json().catch(() => null);
  const input = Array.isArray(body?.days) ? body.days : body ? [body] : [];
  if (!input.length || input.length > 120) return json({ error: 'Send 1–120 days' }, 400);

  const today = Date.now() + 36 * 3600_000; // allow for time zones
  const rows: Record<string, unknown>[] = [];
  for (const d of input) {
    if (!/^\d{4}-\d\d-\d\d$/.test(d?.date ?? '') || Date.parse(d.date) > today || Date.parse(d.date) < Date.parse('2015-01-01')) return json({ error: `Bad date: ${d?.date}` }, 400);
    const row: Record<string, unknown> = { user_id: owner.user_id, date: d.date, source: String(d.source ?? 'upload').slice(0, 30), updated_at: new Date().toISOString() };
    for (const [k, max] of [['steps', 200000], ['active', 1440], ['kcal', 20000], ['sleep', 1440]] as const) {
      const v = num(d[k], max);
      if (v !== undefined) row[k] = v;
    }
    rows.push(row);
  }
  const { error } = await db.from('daily_summaries').upsert(rows, { onConflict: 'user_id,date' });
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true, days: rows.length });
});
