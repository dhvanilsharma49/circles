// Circles scoring and ranking. Pure functions over members' daily summaries, no DOM.
//
// A member's day is { steps, active (min), kcal, sleep (min) }, each compared with that member's OWN goal,
// so people of different fitness levels (and different watches) compete fairly:
//   factor % = min(1, value / goal)         day score = average of the factors that member shares
//   "hit" day = score >= 75%                streak = consecutive hit days up to the end of the period
// Period results average the daily values over days that have data.
import { addDays, bounds, shift, todayIso } from './periods.js?v=f43ff0b1';

export const FACTORS = [
  { key: 'steps',  label: 'Steps',           short: 'Steps',      glyph: '⚑', unit: '',     fmt: v => Math.round(v).toLocaleString() },
  { key: 'active', label: 'Active minutes',  short: 'Active min', glyph: '◔', unit: 'min',  fmt: v => String(Math.round(v)) },
  { key: 'kcal',   label: 'Active calories', short: 'Calories',   glyph: '✦', unit: 'kcal', fmt: v => Math.round(v).toLocaleString() },
  { key: 'sleep',  label: 'Sleep',           short: 'Sleep',      glyph: '☾', unit: '',     fmt: v => `${Math.floor(v / 60)}h ${String(Math.round(v % 60)).padStart(2, '0')}m` },
];
export const FACTOR = Object.fromEntries(FACTORS.map(f => [f.key, f]));
export const METRICS = [
  { key: 'score', label: 'Overall', glyph: '◎' },
  ...FACTORS.map(f => ({ key: f.key, label: f.short, glyph: f.glyph })),
  { key: 'streak', label: 'Streak', glyph: '✧' },
];
export const HIT = 0.75;
const EPOCH = '0000-01-01';

/** Precompute each member's per-day factor % and score (call again after sharing settings change). */
export function prepare(members) {
  for (const m of members) {
    m.scored = new Map();
    for (const [date, day] of m.days) {
      let n = 0, sum = 0;
      const pcts = {};
      for (const f of FACTORS) {
        if (!m.share[f.key]) continue;
        const v = day[f.key];
        if (v == null) continue;
        const p = Math.min(1, v / m.goals[f.key]);
        pcts[f.key] = p; sum += p; n++;
      }
      if (n) m.scored.set(date, { score: sum / n, pcts });
    }
    m.first = [...m.days.keys()].sort()[0] || todayIso();
  }
}

const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000);

/** Consecutive hit days up to `end`. Days without data are skipped, not counted as misses. */
export function streak(m, end) {
  const today = todayIso();
  let d = end > today ? today : end;
  const hit = (x) => (m.scored.get(x)?.score ?? 0) >= HIT;
  if (d === today && !hit(d)) d = addDays(d, -1); // today is still in progress
  let n = 0;
  for (; d >= m.first; d = addDays(d, -1)) {
    if (!m.scored.has(d)) continue;
    if (!hit(d)) break;
    n++;
  }
  return n;
}

export function stat(m, start, end) {
  const today = todayIso();
  if (end > today) end = today;
  const from = start < m.first ? m.first : start;
  let n = 0, sc = 0;
  const sum = {}, psum = {}, cnt = {};
  for (let d = from; d <= end; d = addDays(d, 1)) {
    const r = m.scored.get(d);
    if (!r) continue;
    n++; sc += r.score;
    for (const k in r.pcts) {
      sum[k] = (sum[k] || 0) + m.days.get(d)[k];
      psum[k] = (psum[k] || 0) + r.pcts[k];
      cnt[k] = (cnt[k] || 0) + 1;
    }
  }
  const avg = {}, pct = {};
  for (const k in cnt) { avg[k] = sum[k] / cnt[k]; pct[k] = psum[k] / cnt[k] * 100; }
  return { n, span: Math.max(1, daysBetween(from, end) + 1), score: n ? sc / n * 100 : null, avg, pct, streak: streak(m, end) };
}

export const rangeOf = (period, date) => (period === 'all' ? { start: EPOCH, end: todayIso() } : bounds(period, date));
export const prevRangeOf = (period, date) =>
  period === 'all' ? { start: EPOCH, end: addDays(todayIso(), -7) } : bounds(period, shift(period, date, -1));

/**
 * Leaderboard for one metric. by: 'pct' (share of own goal, fair) or 'raw' (actual numbers).
 * Returns ranked items { m, rank, value, frac, s } and `hidden` members (not shared / no data).
 */
export function rank(members, metric, by, range) {
  const scored = [], hidden = [];
  for (const m of members) {
    const s = stat(m, range.start, range.end);
    let value = null, why = null;
    if (!s.n) why = 'No data';
    else if (metric === 'score') value = s.score;
    else if (metric === 'streak') value = s.streak;
    else if (!m.share[metric]) why = 'Not shared';
    else value = by === 'raw' ? s.avg[metric] : s.pct[metric];
    if (value == null) hidden.push({ m, why }); else scored.push({ m, value, s });
  }
  scored.sort((a, b) => b.value - a.value || b.s.n - a.s.n || a.m.name.localeCompare(b.m.name));
  const top = scored[0]?.value || 1;
  scored.forEach((it, i) => {
    it.rank = i + 1;
    it.frac = metric === 'score' || (FACTOR[metric] && by === 'pct') ? Math.min(1, it.value / 100) : Math.min(1, it.value / Math.max(top, 1));
  });
  return { ranked: scored, hidden };
}

/** Hall of fame over the member's whole history. */
export function records(members) {
  const rec = { streak: null, steps: null, sleep: null, week: null };
  const better = (cur, v) => !cur || v > cur.value;
  for (const m of members) {
    const dates = [...m.scored.keys()].sort();
    let run = 0, prev = null;
    for (const d of dates) {
      if (m.scored.get(d).score >= HIT) { run++; if (better(rec.streak, run)) rec.streak = { m, value: run, date: d }; } else run = 0;
      prev = d;
    }
    for (const [d, day] of m.days) {
      if (m.share.steps && day.steps != null && better(rec.steps, day.steps)) rec.steps = { m, value: day.steps, date: d };
      if (m.share.sleep && day.sleep != null && day.sleep < 600 && better(rec.sleep, day.sleep)) rec.sleep = { m, value: day.sleep, date: d };
    }
    const today = todayIso();
    for (let s = bounds('week', m.first).start; s <= today; s = addDays(s, 7)) {
      const st = stat(m, s, addDays(s, 6));
      if (st.n >= 5 && better(rec.week, st.score)) rec.week = { m, value: st.score, date: s };
    }
  }
  return rec;
}

/** Circle-wide average score for a day (used as the tick on member charts). */
export function circleDayScore(members, date) {
  const v = members.map(m => m.scored.get(date)?.score).filter(x => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length * 100 : null;
}
