// Pull each connected person's DAILY totals (steps, active minutes, active calories, sleep) from the Google Health API.
// Every run re-reads the last 3 days (late watch syncs), then backfills older days in 30-day chunks up to ~120 days.
// Auth: x-sync-key (scheduler), or a signed-in user (their own data only). Body {user} limits a scheduler call to one person.
import { accessToken, admin, CORS, HEALTH, healthFetch, json, ReconnectRequired, safeEqual, userFromRequest, allPages } from '../_shared/google.ts';

const RECENT_DAYS = 3, CHUNK_DAYS = 30, HISTORY_DAYS = 120, TIME_BUDGET_MS = 100_000;
type DB = ReturnType<typeof admin>;

/* ---------- Dates in each person's own time zone ---------- */
const fmt = (tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
const addDays = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
function tzOffsetMs(tz: string, at: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
    .formatToParts(new Date(at)).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - at;
}
function midnight(tz: string, d: string) {
  const guess = Date.parse(d + 'T00:00:00Z');
  let t = guess - tzOffsetMs(tz, guess); t = guess - tzOffsetMs(tz, t);
  return new Date(t).toISOString();
}
const civil = (d: string) => { const [y, m, day] = d.split('-').map(Number); return { date: { year: y, month: m, day }, time: {} }; };
const civilToIso = (c: any) => { const d = c?.date ?? c; return `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`; };
const num = (v: unknown) => (v == null || v === '' ? null : Number(v));

/* ---------- Readers ---------- */
type Daily = Record<string, { steps?: number; active?: number; kcal?: number; sleep?: number }>;

async function rollupPages(token: string, type: string, from: string, to: string, maxDays: number) {
  const out: any[] = [];
  for (let s = from; s < to; s = addDays(s, maxDays)) {
    const e = addDays(s, maxDays) < to ? addDays(s, maxDays) : to;
    let pageToken: string | undefined;
    do {
      const res = await healthFetch(token, `${HEALTH}/${type}/dataPoints:dailyRollUp`, { method: 'POST', body: JSON.stringify({ range: { start: civil(s), end: civil(e) }, windowSizeDays: 1, pageSize: maxDays, ...(pageToken ? { pageToken } : {}) }) });
      out.push(...(res.rollupDataPoints ?? []));
      pageToken = res.nextPageToken || undefined;
    } while (pageToken);
  }
  return out;
}

const READERS: Record<string, (t: string, tz: string, from: string, to: string, d: Daily) => Promise<void>> = {
  async steps(t, _tz, from, to, d) { for (const p of await rollupPages(t, 'steps', from, to, 90)) (d[civilToIso(p.civilStartTime)] ??= {}).steps = Math.round(num(p.steps?.countSum) ?? 0); },
  async active(t, _tz, from, to, d) {
    for (const p of await rollupPages(t, 'active-minutes', from, to, 14)) {
      const lv = p.activeMinutes?.activeMinutesRollupByActivityLevel ?? [];
      (d[civilToIso(p.civilStartTime)] ??= {}).active = Math.round(lv.filter((x: any) => x.activityLevel === 'MODERATE' || x.activityLevel === 'VIGOROUS').reduce((s: number, x: any) => s + (num(x.activeMinutesSum) ?? 0), 0));
    }
  },
  async kcal(t, _tz, from, to, d) {
    for (const p of await rollupPages(t, 'active-energy-burned', from, to, 90)) { const v = num(p.activeEnergyBurned?.kcalSum); if (v != null) (d[civilToIso(p.civilStartTime)] ??= {}).kcal = Math.round(v); }
  },
  // Minutes asleep (awake time excluded), counted on the day the sleep ended.
  async sleep(t, tz, from, to, d) {
    const field = 'sleep.interval.end_time', f = fmt(tz);
    const filter = `${field} >= "${midnight(tz, from)}" AND ${field} < "${midnight(tz, to)}"`;
    const pts = await allPages(t, (page) => `${HEALTH}/sleep/dataPoints:reconcile?` + new URLSearchParams({ filter, pageSize: '25', ...(page ? { pageToken: page } : {}) }));
    const mins: Record<string, number> = {};
    for (const p of pts) {
      const s = p.sleep; if (!s?.interval) continue;
      const stages = (s.stages ?? []).filter((x: any) => !['AWAKE', 'RESTLESS'].includes(x.type));
      const total = (s.stages?.length ? stages : [s.interval]).reduce((sum: number, x: any) => sum + (Date.parse(x.endTime) - Date.parse(x.startTime)) / 60000, 0);
      const day = f.format(new Date(s.interval.endTime));
      mins[day] = (mins[day] ?? 0) + total;
    }
    for (const [day, m] of Object.entries(mins)) (d[day] ??= {}).sleep = Math.round(m);
  },
};

async function syncRange(db: DB, user: string, token: string, tz: string, from: string, to: string) {
  const errors: string[] = [], daily: Daily = {};
  for (const [k, read] of Object.entries(READERS)) {
    try { await read(token, tz, from, to, daily); } catch (e) { if (e instanceof ReconnectRequired) throw e; errors.push(`${k}: ${(e as Error).message}`); }
  }
  const rows = Object.entries(daily).filter(([d]) => d >= from && d < to).map(([date, v]) => ({ date, ...v }));
  if (rows.length) { const { error } = await db.rpc('merge_days', { p_user: user, p_rows: rows }); if (error) errors.push(`write: ${error.message}`); }
  return errors;
}

async function syncUser(db: DB, conn: any, started: number) {
  const tz = conn.tz || 'UTC', today = fmt(tz).format(new Date()), tomorrow = addDays(today, 1);
  const fail = async (e: unknown) => {
    const msg = e instanceof ReconnectRequired ? `reconnect_required: ${e.message}` : (e as Error).message;
    await db.from('google_connections').update({ last_error: msg }).eq('user_id', conn.user_id);
    return { user: conn.user_id.slice(0, 8), error: msg };
  };
  try {
    const token = await accessToken(conn.refresh_token);
    const recentFrom = addDays(today, -(RECENT_DAYS - 1));
    const errors = await syncRange(db, conn.user_id, token, tz, recentFrom, tomorrow);
    let oldest: string = conn.backfilled_to ?? recentFrom;
    const floor = addDays(today, -HISTORY_DAYS);
    while (oldest > floor && Date.now() - started < TIME_BUDGET_MS) {
      const from = addDays(oldest, -CHUNK_DAYS) < floor ? floor : addDays(oldest, -CHUNK_DAYS);
      errors.push(...await syncRange(db, conn.user_id, token, tz, from, oldest));
      oldest = from;
      await db.from('google_connections').update({ backfilled_to: oldest }).eq('user_id', conn.user_id);
    }
    await db.from('google_connections').update({ last_sync_at: new Date().toISOString(), backfilled_to: oldest, last_error: errors.length ? errors.slice(0, 4).join(' | ').slice(0, 800) : null }).eq('user_id', conn.user_id);
    return { user: conn.user_id.slice(0, 8), history_from: oldest, errors };
  } catch (e) { return await fail(e); }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const started = Date.now(), db = admin();
  const body = await req.json().catch(() => ({}));

  let only: string | null = null;
  const key = req.headers.get('x-sync-key') ?? '';
  let allowed = false;
  if (key) { const { data } = await db.rpc('sync_key'); allowed = typeof data === 'string' && safeEqual(key, data); if (allowed && typeof body.user === 'string') only = body.user; }
  if (!allowed) { only = await userFromRequest(req); allowed = !!only; }
  if (!allowed) return json({ error: 'Unauthorized' }, 401);

  let q = db.from('google_connections').select('*');
  if (only) q = q.eq('user_id', only);
  const { data: conns, error } = await q;
  if (error) return json({ error: error.message }, 500);
  const results = [];
  for (const c of conns ?? []) results.push(await syncUser(db, c, started));
  return json({ ok: true, ms: Date.now() - started, results });
});
