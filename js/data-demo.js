// Simulated circle for designing the UI: 8 friends, up to 200 days of daily summaries.
// A real source would return the same shape: { circle, members: [{ id, name, device, goals, share, days: Map(date -> {steps, active, kcal, sleep}) }] }.
import { addDays, todayIso, parse } from './periods.js?v=0295b75e';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hash = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

const G = (steps, active, kcal, sleepH) => ({ steps, active, kcal, sleep: sleepH * 60 });
// lv = how close each person typically gets to their own goal; trend = improving (+) or slipping (-) over time.
const SPECS = [
  { id: 'you',   name: 'You',   me: true, owner: true, device: 'Fitbit',      joined: 200, goals: G(10000, 45, 600, 8),   lv: { steps: .93, active: 1.0, kcal: .9, sleep: .9 }, trend: .10, skip: .03 },
  { id: 'riya',  name: 'Riya',  device: 'Apple Watch', joined: 200, goals: G(12000, 50, 650, 7.5), lv: { steps: 1.04, active: 1.06, kcal: 1.0, sleep: .92 }, trend: .04, skip: .02 },
  { id: 'arjun', name: 'Arjun', device: 'Apple Watch', joined: 185, goals: G(9000, 40, 700, 8),    lv: { steps: .96, active: .98, kcal: 1.08, sleep: 1.02 }, trend: -.06, skip: .04 },
  { id: 'maya',  name: 'Maya',  device: 'Apple Watch', joined: 170, goals: G(10000, 30, 500, 8),   lv: { steps: 1.0, active: .9, kcal: .92, sleep: 1.05 }, trend: .02, skip: .03 },
  { id: 'sam',   name: 'Sam',   device: 'Apple Watch', joined: 150, goals: G(8000, 60, 800, 7),    lv: { steps: .88, active: 1.1, kcal: 1.1, sleep: .88 }, trend: .08, skip: .05 },
  { id: 'leo',   name: 'Leo',   device: 'Apple Watch', joined: 120, goals: G(10000, 40, 550, 8),   lv: { steps: .62, active: .6, kcal: .7, sleep: .94 }, trend: .14, skip: .06 },
  { id: 'nina',  name: 'Nina',  device: 'Apple Watch', joined: 12,  goals: G(11000, 45, 600, 7.5), lv: { steps: 1.02, active: .95, kcal: 1.0, sleep: 1.0 }, trend: 0, skip: 0 },
  { id: 'omar',  name: 'Omar',  device: 'Apple Watch', joined: 90,  goals: G(9500, 35, 500, 8),    lv: { steps: .8, active: .78, kcal: .82, sleep: .88 }, trend: -.03, skip: .04, hide: ['sleep'] },
];

function load(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }

export function createDemo() {
  const today = todayIso();
  const now = new Date();
  const dayFrac = Math.min(1, Math.max(.2, (now.getHours() + now.getMinutes() / 60) / 21)); // today is still in progress
  const savedShare = load('circles.share', null);

  const members = SPECS.map(sp => {
    const days = new Map();
    for (let i = sp.joined; i >= 0; i--) {
      const date = addDays(today, -i);
      const r = rng(hash(sp.id + date));
      if (i > 0 && r() < sp.skip) continue; // missed sync
      const weekend = [0, 6].includes(parse(date).getDay());
      const drift = 1 + sp.trend * (1 - i / Math.max(sp.joined, 1) - 0.5);
      const f = i === 0 ? dayFrac : 1;
      days.set(date, {
        steps:  Math.round(sp.goals.steps  * sp.lv.steps  * (0.5 + r() * 0.8) * (weekend ? 0.92 : 1) * drift * f),
        active: Math.round(sp.goals.active * sp.lv.active * (0.3 + r() * 1.05) * (weekend ? 1.05 : 1) * drift * f),
        kcal:   Math.round(sp.goals.kcal   * sp.lv.kcal   * (0.45 + r() * 0.9) * drift * f),
        sleep:  Math.round(sp.goals.sleep  * sp.lv.sleep  * (0.84 + r() * 0.28)),
      });
    }
    const share = { steps: true, active: true, kcal: true, sleep: true };
    for (const k of sp.hide || []) share[k] = false;
    if (sp.me && savedShare) Object.assign(share, savedShare);
    return { ...sp, share, days, joinedOn: addDays(today, -sp.joined) };
  });

  return {
    circle: { name: 'Gym Crew', code: 'gym-crew-7k2x', created: addDays(today, -200) },
    members,
    saveShare(share) { try { localStorage.setItem('circles.share', JSON.stringify(share)); } catch { /* storage may be blocked */ } },
  };
}
