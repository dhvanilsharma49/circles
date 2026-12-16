// Circles UI. mountCircles(root, { source, prefix }) renders into any element, so the same code runs
// standalone (index.html) or as a tab inside Vitals (pass prefix to keep its hash router out of the way).
import * as P from './periods.js?v=59b08ebd';
import { FACTORS, FACTOR, METRICS, HIT, prepare, stat, rank, rangeOf, prevRangeOf, records, circleDayScore } from './model.js?v=59b08ebd';
import { esc, avatar, ring, bar, ICONS } from './ui.js?v=59b08ebd';
import { INGEST_URL } from './config.js?v=59b08ebd';
import { pullToRefresh } from './pull.js?v=59b08ebd';

const PERIODS = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['all', 'All time']];
const PREV_WORD = { day: 'yesterday', week: 'last week', month: 'last month', all: 'a week ago' };
const VIEWS = ['board', 'factors', 'member', 'circle', 'join', 'admin'];

export function mountCircles(root, { source, prefix = '' } = {}) {
  const { circle, members, live } = source;
  prepare(members);
  const me = members.find(m => m.me);
  const today = P.todayIso();
  const byId = (id) => members.find(m => m.id === id) || me;
  let route = parseRoute();
  let lastView = null, dir = 0;

  /* ---------- Circle switcher (top bar) ---------- */
  function acronym(name) {
    const words = String(name).split(/[^A-Za-z0-9]+/).filter(Boolean);
    if (!words.length) return '?';
    return (words.length > 1 ? words.map(w => w[0]).join('').slice(0, 4) : words[0].slice(0, 3)).toUpperCase();
  }
  function switcherHtml() {
    const list = live?.circles || [];
    if (list.length < 2) return '';
    const cur = list.find(c => c.id === circle.id) || list[0];
    return `<div class="cs"><button class="cs-pill" data-switch-toggle aria-haspopup="listbox" aria-expanded="false" aria-label="Switch circle. Current: ${esc(cur.name)}" title="${esc(cur.name)}"><span class="c-dot"></span>${esc(acronym(cur.name))}<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <ul class="cs-menu" role="listbox" hidden>${list.map(c => `<li><button role="option" data-switch-to="${c.id}" aria-selected="${c.id === cur.id}"${c.id === cur.id ? ' class="on"' : ''}><b>${esc(acronym(c.name))}</b><span>${esc(c.name)}</span></button></li>`).join('')}</ul></div>`;
  }
  function closeSwitch() { const m = root.querySelector('.cs-menu'); if (m) { m.hidden = true; root.querySelector('[data-switch-toggle]')?.setAttribute('aria-expanded', 'false'); } }

  /* ---------- Shell ---------- */
  root.innerHTML = `
    <header class="c-top">
      <div class="c-brand"><a class="c-logo" href="#${prefix}/board" aria-label="Circles home">${ICONS.logo}</a><h1>Circles</h1>
        <a class="c-circle-chip" id="c-chip"></a></div>
      <nav class="c-tabs" aria-label="Sections">
        <a class="c-tab" data-view="board" href="#${prefix}/board">${ICONS.board}<span>Board</span></a>
        <a class="c-tab" data-view="factors" href="#${prefix}/factors">${ICONS.factors}<span>Factors</span></a>
        <a class="c-tab" data-view="circle" href="#${prefix}/circle">${ICONS.circle}<span>Circle</span></a>
      </nav>
      <div class="c-actions">${switcherHtml()}<button class="c-icon" data-theme-toggle aria-label="Toggle light and dark theme" title="Theme">${ICONS.theme}</button>
        <a class="c-me" id="c-me" aria-label="Your profile"></a></div>
    </header>
    <main class="c-main" id="c-main"></main>
    <div class="c-tip" role="status" aria-live="polite"></div>
    <div class="c-toast" role="status" aria-live="polite"></div>
    <dialog class="c-dlg" id="c-dlg"></dialog>`;
  if (live?.admin) root.querySelector('.c-tabs').insertAdjacentHTML('beforeend', `<a class="c-tab" data-view="admin" href="#${prefix}/admin">${ICONS.admin}<span>Admin</span></a>`);
  const main = root.querySelector('#c-main'), tip = root.querySelector('.c-tip'), toastEl = root.querySelector('.c-toast'), dlg = root.querySelector('#c-dlg');
  try { const t = localStorage.getItem('circles.theme'); if (t) document.documentElement.dataset.theme = t; } catch { /* storage blocked */ }

  /* ---------- Routing ---------- */
  function parseRoute() {
    let h = location.hash.replace(/^#/, '');
    if (prefix && h.startsWith(prefix)) h = h.slice(prefix.length);
    const [path, qs = ''] = h.split('?');
    const seg = path.split('/').filter(Boolean);
    const q = new URLSearchParams(qs);
    const r = { view: 'board', period: 'day', date: today, metric: 'score', by: 'pct', id: null };
    if (VIEWS.includes(seg[0])) r.view = seg[0];
    let i = 1;
    if (r.view === 'member') { r.id = seg[1] || 'you'; i = 2; }
    if (PERIODS.some(p => p[0] === seg[i])) {
      r.period = seg[i];
      if (/^\d{4}-\d\d-\d\d$/.test(seg[i + 1] || '')) r.date = seg[i + 1];
    }
    if (METRICS.some(m => m.key === q.get('m'))) r.metric = q.get('m');
    if (q.get('by') === 'raw') r.by = 'raw';
    if (r.date > today) r.date = today;
    return r;
  }
  function href(over = {}) {
    const r = { ...route, ...over };
    const q = new URLSearchParams();
    const when = r.period === 'all' ? '/all' : `/${r.period}/${r.date}`;
    let path;
    if (r.view === 'board') {
      path = '/board' + when;
      if (r.metric !== 'score') q.set('m', r.metric);
      if (r.by !== 'pct') q.set('by', r.by);
    } else if (r.view === 'factors') path = '/factors' + when;
    else if (r.view === 'member') path = `/member/${r.id}` + when;
    else path = '/' + r.view;
    const s = q.toString();
    return '#' + prefix + path + (s ? '?' + s : '');
  }
  const go = (over, d = 0) => { dir = d; location.hash = href(over); };
  const step = (d) => {
    if (route.period === 'all' || !['board', 'factors', 'member'].includes(route.view)) return;
    const next = P.shift(route.period, route.date, d);
    if (d > 0 && P.bounds(route.period, next).start > today) return;
    go({ date: next }, d);
  };

  /* ---------- Formatting ---------- */
  const periodName = () => (route.period === 'all' ? 'All time' : P.label(route.period, route.date));
  function fmtItem(it, metric = route.metric, by = route.by) {
    const s = it.s;
    if (metric === 'score') return { main: Math.round(it.value), unit: '/100', sub: `${s.n} of ${s.span} days` };
    if (metric === 'streak') return { main: it.value, unit: it.value === 1 ? 'day' : 'days', sub: `${s.n} of ${s.span} days` };
    const f = FACTOR[metric], raw = f.fmt(s.avg[metric]) + (f.unit ? ' ' + f.unit : ''), pct = Math.round(s.pct[metric]) + '%';
    return by === 'raw' ? { main: f.fmt(s.avg[metric]), unit: f.unit, sub: pct } : { main: pct, unit: '', sub: raw };
  }
  function diffText(a, b, metric = route.metric, by = route.by) {
    const d = Math.abs(a.value - b.value);
    if (metric === 'streak') return `${d} day${d === 1 ? '' : 's'}`;
    if (metric === 'score' || by === 'pct') return `${d < 10 ? d.toFixed(1) : Math.round(d)} pts`;
    const f = FACTOR[metric];
    return f.fmt(d) + (f.unit ? ' ' + f.unit : '');
  }
  const deltaOf = (rk, prev) => (prev == null ? { t: 'new', c: 'same', a: 'New this period' }
    : prev > rk ? { t: '▲' + (prev - rk), c: 'up', a: `Up ${prev - rk}` }
    : prev < rk ? { t: '▼' + (rk - prev), c: 'down', a: `Down ${rk - prev}` } : { t: '–', c: 'same', a: 'No change' });

  /* ---------- Shared controls ---------- */
  function periodBar() {
    const seg = PERIODS.map(([k, l]) => `<a role="tab" aria-selected="${route.period === k}" class="c-seg-btn${route.period === k ? ' on' : ''}" href="${href({ period: k })}">${l}</a>`).join('');
    let nav;
    if (route.period === 'all') nav = `<span class="c-nav-label muted">Since you all started</span>`;
    else {
      const current = P.bounds(route.period, today).start === P.bounds(route.period, route.date).start;
      const nextOff = P.bounds(route.period, P.shift(route.period, route.date, 1)).start > today;
      nav = `<button class="c-icon" data-nav="-1" aria-label="Previous ${route.period}">‹</button>
        <span class="c-nav-label" aria-live="polite">${esc(P.label(route.period, route.date))}</span>
        <button class="c-icon" data-nav="1" aria-label="Next ${route.period}" ${nextOff ? 'disabled' : ''}>›</button>
        ${current ? '' : `<a class="c-chip small" href="${href({ date: today })}">Today</a>`}`;
    }
    return `<div class="c-periodbar"><div class="c-seg" role="tablist" aria-label="Period">${seg}</div><div class="c-nav">${nav}</div></div>`;
  }
  function metricChips() {
    const chips = METRICS.map(m => `<a class="c-chip${route.metric === m.key ? ' on' : ''}" href="${href({ metric: m.key })}"><span class="c-gl" aria-hidden="true">${m.glyph}</span>${m.label}</a>`).join('');
    const by = FACTOR[route.metric] ? `<div class="c-seg small" role="group" aria-label="Rank by">
      <a class="c-seg-btn${route.by === 'pct' ? ' on' : ''}" href="${href({ by: 'pct' })}" title="Fair across different goals">% of goal</a>
      <a class="c-seg-btn${route.by === 'raw' ? ' on' : ''}" href="${href({ by: 'raw' })}" title="Actual numbers">Actual</a></div>` : '';
    return `<div class="c-chips-row"><div class="c-chips" role="tablist" aria-label="Ranking">${chips}</div>${by}</div>`;
  }

  /* ---------- Board ---------- */
  function boardView() {
    const range = rangeOf(route.period, route.date);
    const now = rank(members, route.metric, route.by, range);
    const before = rank(members, route.metric, route.by, prevRangeOf(route.period, route.date));
    const prevRank = new Map(before.ranked.map(i => [i.m.id, i.rank]));
    return `<div class="c-board">
      <div class="c-controls">${periodBar()}${metricChips()}</div>
      <div class="c-col">
        <div class="c-o3">${podium(now)}</div>
        <section class="c-card c-o4" aria-label="Leaderboard">
          <div class="c-card-head"><h2>${esc(METRICS.find(m => m.key === route.metric).label)} leaderboard</h2><span class="muted">${esc(periodName())}</span></div>
          <div class="c-list">${listRows(now, prevRank)}</div>
        </section>
      </div>
      <div class="c-col">
        <div class="c-o2">${standing(now, prevRank)}</div>
        <div class="c-o5">${highlights(range)}</div>
      </div>
    </div>`;
  }

  function podium(res) {
    const top = res.ranked.slice(0, 3);
    if (top.length < 2) return '';
    const order = top.length === 3 ? [top[1], top[0], top[2]] : top;
    return `<section class="c-card c-podium" aria-label="Top ${top.length}">${order.map(it => {
      const f = fmtItem(it), first = it.rank === 1;
      return `<a class="c-pod${first ? ' first' : ''}${it.m.me ? ' me' : ''}" href="${href({ view: 'member', id: it.m.id })}">
        <span class="c-pod-av">${ring(it.frac, { size: first ? 92 : 72, stroke: first ? 7 : 6, me: it.m.me, inner: avatar(it.m, first ? 'lg' : 'md') })}<span class="c-medal">${it.rank}</span></span>
        <b class="c-pod-name">${esc(it.m.name)}</b>
        <span class="c-pod-val">${f.main}<em>${f.unit}</em></span><small class="muted">${esc(f.sub)}</small></a>`;
    }).join('')}</section>`;
  }

  function listRows(res, prevRank) {
    const rows = res.ranked.map((it, i) => {
      const f = fmtItem(it), d = deltaOf(it.rank, prevRank.get(it.m.id));
      return `<a class="c-row${it.m.me ? ' me' : ''}" data-id="${it.m.id}" style="--i:${i}" href="${href({ view: 'member', id: it.m.id })}">
        <span class="c-rank">${it.rank}</span>${avatar(it.m)}
        <span class="c-who"><b>${esc(it.m.name)}${it.m.me ? '' : ''}</b><small>${esc(it.m.device)} · ${esc(f.sub)}</small>${bar(it.frac, it.m.me)}</span>
        <span class="c-val"><b>${f.main}</b><em>${f.unit}</em></span>
        <span class="c-delta ${d.c}" aria-label="${d.a}">${d.t}</span></a>`;
    }).join('');
    const muted = res.hidden.map(h => `<div class="c-row muted-row">
        <span class="c-rank">–</span>${avatar(h.m)}<span class="c-who"><b>${esc(h.m.name)}</b><small>${esc(h.why)}</small></span><span></span><span></span></div>`).join('');
    return rows + muted || '<p class="muted pad">Nobody has data for this period yet.</p>';
  }

  function standing(res, prevRank) {
    const mine = res.ranked.find(i => i.m.me);
    if (!mine) return `<section class="c-card"><div class="c-eyebrow">Your standing</div><p class="muted">No data for you in this period${route.metric !== 'score' && !me.share[route.metric] && FACTOR[route.metric] ? ` (you're not sharing ${FACTOR[route.metric].short.toLowerCase()})` : ''}.</p></section>`;
    const f = fmtItem(mine), n = res.ranked.length, leader = res.ranked[0], d = deltaOf(mine.rank, prevRank.get(me.id));
    let gap;
    if (mine.rank > 1) {
      gap = `<div class="c-gap"><div class="c-gap-line"><span>You</span>${bar(mine.frac, true)}<b>${f.main}</b></div>
        <div class="c-gap-line"><span>${esc(leader.m.name)}</span>${bar(leader.frac)}<b>${fmtItem(leader).main}</b></div></div>
        <p class="c-gap-text"><b>${diffText(mine, leader)}</b> behind ${esc(leader.m.name)}</p>`;
    } else if (res.ranked[1]) {
      gap = `<p class="c-gap-text"><b>${diffText(mine, res.ranked[1])}</b> ahead of ${esc(res.ranked[1].m.name)}</p>`;
    } else gap = '';
    return `<section class="c-card c-standing">
      <div class="c-eyebrow">Your standing</div>
      <div class="c-standing-top">
        <div><div class="c-big">#${mine.rank}<small> of ${n}</small></div>
          <div class="muted">${esc(periodName())} · <span class="c-delta ${d.c}" aria-label="${d.a}">${d.t}</span> vs ${PREV_WORD[route.period]}</div></div>
        ${ring(mine.frac, { size: 84, stroke: 8, me: true, inner: `<span class="c-ring-n">${f.main}<em>${f.unit}</em></span>` })}
      </div>${gap}</section>`;
  }

  function highlights(range) {
    const items = [];
    const top = (metric, by = 'raw') => rank(members, metric, by, range).ranked[0];
    const steps = top('steps'), sleep = top('sleep'), run = top('streak');
    const now = rank(members, 'score', 'pct', range).ranked, prev = rank(members, 'score', 'pct', prevRangeOf(route.period, route.date)).ranked;
    const gain = now.map(it => { const p = prev.find(x => x.m.id === it.m.id); return p ? { m: it.m, d: it.value - p.value } : null; }).filter(Boolean).sort((a, b) => b.d - a.d)[0];
    if (steps) items.push(['⚑', 'Most steps', steps.m, `${FACTOR.steps.fmt(steps.value)} a day`]);
    if (sleep) items.push(['☾', 'Best sleep', sleep.m, FACTOR.sleep.fmt(sleep.value)]);
    if (gain && gain.d > 0.5) items.push(['↗', 'Most improved', gain.m, `+${gain.d.toFixed(1)} pts vs ${PREV_WORD[route.period]}`]);
    if (run && run.value > 0) items.push(['✧', 'Longest streak', run.m, `${run.value} day${run.value === 1 ? '' : 's'}`]);
    return `<section class="c-card"><div class="c-card-head"><h2>Highlights</h2><span class="muted">${esc(periodName())}</span></div>
      <ul class="c-hl">${items.map(([g, t, m, v]) => `<li><span class="c-gl-dot" aria-hidden="true">${g}</span>
        <a class="c-hl-t" href="${href({ view: 'member', id: m.id })}"><b>${t}</b><small>${esc(m.name)}${m.me ? '' : ''}</small></a><span class="c-hl-v">${esc(v)}</span></li>`).join('') || '<li class="muted">Nothing to highlight yet.</li>'}</ul></section>`;
  }

  /* ---------- Factors ---------- */
  function factorsView() {
    const range = rangeOf(route.period, route.date);
    const defs = [...FACTORS.map(f => ({ key: f.key, label: f.label, glyph: f.glyph })), { key: 'streak', label: 'Streak', glyph: '✧' }];
    const cards = defs.map(d => {
      const res = rank(members, d.key, 'pct', range), top = res.ranked.slice(0, 3);
      const mine = res.ranked.find(i => i.m.me);
      const rows = top.map(it => { const f = fmtItem(it, d.key, 'pct'); return `<li class="${it.m.me ? 'me' : ''}"><span class="c-rank">${it.rank}</span>${avatar(it.m, 'sm')}
        <span class="c-who"><b>${esc(it.m.name)}</b>${bar(it.frac, it.m.me)}</span><span class="c-val"><b>${f.main}</b><em>${f.unit}</em></span></li>`; }).join('');
      const foot = mine ? `You · <b>#${mine.rank}</b> of ${res.ranked.length} · ${fmtItem(mine, d.key, 'pct').main}` : `You · ${FACTOR[d.key] && !me.share[d.key] ? 'not shared' : 'no data'}`;
      return `<a class="c-card c-fcard" href="${href({ view: 'board', metric: d.key })}">
        <div class="c-card-head"><h2><span class="c-gl-dot" aria-hidden="true">${d.glyph}</span>${d.label}</h2><span class="muted">See all ›</span></div>
        <ul class="c-mini">${rows || '<li class="muted">No data yet.</li>'}</ul><div class="c-foot muted">${foot}</div></a>`;
    }).join('');
    const rec = records(members);
    const tile = (label, r, fmt) => r ? `<a class="c-card c-rec" href="${href({ view: 'member', id: r.m.id })}"><span class="c-eyebrow">${label}</span>
      <b class="c-rec-v">${fmt(r.value)}</b><span class="muted">${esc(r.m.name)} · ${P.parse(r.date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span></a>` : '';
    return `<div class="c-controls">${periodBar()}</div>
      <p class="c-lede muted">Who is on top in each thing, ranked by share of each person's own goal. Tap a card for the full board.</p>
      <div class="c-grid">${cards}</div>
      <div class="c-section-h"><h2>Records</h2><span class="muted">All time</span></div>
      <div class="c-recs">${tile('Longest streak', rec.streak, v => `${v} days`)}${tile('Most steps in a day', rec.steps, v => v.toLocaleString())}
        ${tile('Best night of sleep', rec.sleep, v => FACTOR.sleep.fmt(v))}${tile('Best week', rec.week, v => `${v.toFixed(0)}/100`)}</div>`;
  }

  /* ---------- Member ---------- */
  function memberView() {
    const m = byId(route.id), range = rangeOf(route.period, route.date);
    const s = stat(m, range.start, range.end);
    const overall = rank(members, 'score', 'pct', range);
    const place = overall.ranked.find(i => i.m.id === m.id);
    const tiles = [...FACTORS.map(f => ({ key: f.key, label: f.label, f })), { key: 'streak', label: 'Streak' }].map(t => {
      const res = rank(members, t.key, 'pct', range), it = res.ranked.find(i => i.m.id === m.id);
      if (!it) return `<div class="c-card c-tile"><div class="c-eyebrow">${t.label}</div><div class="c-tile-v muted">${t.f && !m.share[t.key] ? 'Not shared' : '–'}</div></div>`;
      const f = fmtItem(it, t.key, 'pct');
      const big = t.key === 'streak' ? `${it.value}<em>${it.value === 1 ? 'day' : 'days'}</em>` : f.main;
      const goal = t.f ? `Goal ${t.key === 'sleep' ? t.f.fmt(m.goals.sleep) : t.f.fmt(m.goals[t.key]) + (t.f.unit ? ' ' + t.f.unit : '')}` : `Hit = ${Math.round(HIT * 100)}%+ day`;
      return `<a class="c-card c-tile" href="${href({ view: 'board', metric: t.key })}"><div class="c-eyebrow">${t.label}</div>
        <div class="c-tile-v">${big}</div><div class="muted small">${t.f ? esc(f.sub) + ' avg' : esc(f.sub)}</div>${bar(it.frac, m.me)}
        <div class="c-tile-f"><span class="muted small">${goal}</span><span class="c-rankchip">#${it.rank}</span></div></a>`;
    }).join('');

    // 14 daily bars ending at the end of the selected period
    const end = range.end > today ? today : range.end;
    const days = P.dates(P.addDays(end, -13), end);
    const cols = days.map(d => {
      const sc = m.scored.get(d), cs = circleDayScore(members, d), v = sc ? sc.score * 100 : null;
      const lines = [P.parse(d).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }),
        v == null ? 'No data' : `Score ${Math.round(v)}${v >= HIT * 100 ? ' · day hit' : ''}`,
        ...(sc ? FACTORS.filter(f => sc.pcts[f.key] != null).map(f => `${f.short} ${f.fmt(m.days.get(d)[f.key])} · ${Math.round(sc.pcts[f.key] * 100)}%`) : []),
        cs == null ? '' : `Circle average ${Math.round(cs)}`].filter(Boolean).join('|');
      return `<div class="c-colwrap" data-tip="${esc(lines)}" tabindex="0"><div class="c-bcol">
        ${v == null ? '' : `<i class="c-colbar${v >= HIT * 100 ? '' : ' miss'}" style="height:${v}%"></i>`}
        ${cs == null ? '' : `<u class="c-tick" style="bottom:${cs}%"></u>`}</div>
        <span class="c-xl">${P.parse(d).toLocaleDateString([], { weekday: 'narrow' })}</span></div>`;
    }).join('');
    const tableRows = days.map(d => { const sc = m.scored.get(d); return `<tr><td>${P.parse(d).toLocaleDateString([], { month: 'short', day: 'numeric' })}</td><td>${sc ? Math.round(sc.score * 100) : '–'}</td><td>${Math.round(circleDayScore(members, d) ?? 0) || '–'}</td></tr>`; }).join('');

    return `<div class="c-controls">${periodBar()}</div>
      <a class="c-back" href="${href({ view: 'board' })}">‹ Board</a>
      <section class="c-card c-mhead">
        ${ring(place ? place.frac : 0, { size: 104, stroke: 8, me: m.me, inner: avatar(m, 'xl') })}
        <div class="c-mhead-t"><h2>${esc(m.name)}${m.me ? ' <span class="c-pill">you</span>' : ''}</h2>
          <p class="muted">${esc(m.device)} · in the circle since ${P.parse(m.joinedOn).toLocaleDateString([], { month: 'short', year: 'numeric' })}</p>
          <div class="c-mchips">${place ? `<span class="c-rankchip big">#${place.rank} overall</span><span class="c-rankchip big plain">${Math.round(place.value)}/100 · ${esc(periodName())}</span>` : '<span class="muted">No data in this period</span>'}
          <span class="c-rankchip big plain">${s.streak}-day streak</span></div></div>
      </section>
      <div class="c-tiles">${tiles}</div>
      <section class="c-card"><div class="c-card-head"><h2>Daily score</h2><span class="muted">Last 14 days</span></div>
        <div class="c-chart"><div class="c-cols">${cols}<i class="c-ref" style="bottom:${HIT * 100}%"><b>Day hit ${HIT * 100}</b></i></div></div>
        <div class="c-legend"><span><i class="sw bar"></i>${esc(m.name)}</span><span><i class="sw tick"></i>Circle average</span><span><i class="sw dash"></i>Day hit</span></div>
        <details class="c-table"><summary>View as table</summary><table><thead><tr><th>Date</th><th>${esc(m.name)}</th><th>Circle avg</th></tr></thead><tbody>${tableRows}</tbody></table></details>
      </section>`;
  }

  /* ---------- Circle ---------- */
  function circleView() {
    const link = live ? `${location.origin}${location.pathname}#/join/${circle.code}` : `${location.origin}${location.pathname}#${prefix}/join`;
    const toggles = FACTORS.map(f => `<li><span class="c-who"><b>${f.label}</b><small>${f.key === 'sleep' ? 'Average sleep duration' : 'Daily average'}</small></span>
      <button class="c-switch" role="switch" aria-checked="${!!me.share[f.key]}" aria-label="Share ${f.label}" data-share="${f.key}"></button></li>`).join('');
    const list = members.map(m => `<li>${avatar(m)}<span class="c-who"><b>${esc(m.name)}${m.me ? ' <span class="c-pill">you</span>' : ''}${m.owner ? ' <span class="c-pill plain">owner</span>' : ''}</b>
      <small>${esc(m.device)} · joined ${P.parse(m.joinedOn).toLocaleDateString([], { month: 'short', year: 'numeric' })}</small></span>
      <span class="c-end"><span class="muted small">${Object.values(m.share).filter(Boolean).length}/4 shared</span>${live && (live.admin || me.owner) && !m.me && !m.owner ? `<button class="c-btn danger sm" data-remove="${m.id}" data-remove-name="${esc(m.name)}">Remove</button>` : ''}</span></li>`).join('');
    return `<div class="c-two">
      <div class="c-col">
        <section class="c-card"><div class="c-card-head"><h2>${esc(circle.name)}</h2><span class="muted">${members.length} members</span></div>
          <p class="muted">Friends see each other's daily averages only: never heart rate, sleep stages or anything minute-by-minute.</p>
          <div class="c-invite"><input readonly value="${esc(link)}" aria-label="Invite link" /><button class="c-btn" data-copy="${esc(link)}">Copy</button></div>
          <div class="c-row-actions"><button class="c-btn ghost" data-native-share="${esc(link)}">Share…</button>${live ? "" : `<a class="c-btn ghost" href="#${prefix}/join">Preview invite page</a>`}</div></section>
        <section class="c-card"><div class="c-card-head"><h2>Members</h2></div><ul class="c-plain">${list}</ul></section>
      </div>
      <div class="c-col">
        <section class="c-card"><div class="c-card-head"><h2>What you share</h2></div>
          <p class="muted">Turn off anything you'd rather keep private. Your overall score is then based only on what you share.</p>
          <ul class="c-plain switches">${toggles}</ul>
          <p class="muted small">Heart rate, HRV and sleep stages are never shared with a circle.</p></section>
        ${live ? livePanels() : `<section class="c-card"><div class="c-card-head"><h2>Where your data comes from</h2></div>
          <p class="muted">${esc(me.device)} via Vitals. Friends on an iPhone can send theirs from Apple Health with a Shortcut.</p></section>`}
        ${live ? '<button class="c-btn ghost" data-sign-out>Sign out</button>' : '<button class="c-btn danger" data-leave>Leave circle</button>'}
      </div></div>`;
  }

  function livePanels() {
    const g = me.goals, d = today;
    const DEVICES = ['Apple Watch', 'Fitbit', 'Fitbit Air', 'Pixel Watch', 'Garmin', 'Samsung', 'Whoop', 'Oura', 'Other'];
    const devOpts = [...(me.device && me.device !== 'Not set' && !DEVICES.includes(me.device) ? [me.device] : []), ...DEVICES]
      .map(x => `<option${x === me.device ? ' selected' : ''}>${esc(x)}</option>`).join('');
    const circlesList = live.circles.length > 1 ? `<label class="c-field"><span>Switch circle</span><select id="c-switch">${live.circles.map(c => `<option value="${c.id}"${c.id === circle.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : '';
    return `<section class="c-card"><div class="c-card-head"><h2>Connect your data</h2></div>
        <p class="muted">Connect Google Health once and your numbers arrive on their own, every day. Nothing to type.</p>
        <div id="c-google" class="c-google"><p class="muted small">Checking…</p></div>
        <p class="muted small">Apple Watch? Get your Apple Health data into the Google Health app first, then connect here. Circles only reads steps, calories and sleep. Never heart rate.</p></section>
      <section class="c-card"><div class="c-card-head"><h2>Your goals</h2></div>
        <form class="c-form grid" id="c-goals" novalidate>
          <label class="c-field wide"><span>Your device</span><select name="device"><option value=""${me.device === 'Not set' ? ' selected' : ''}>Not set</option>${devOpts}</select></label>
          <label class="c-field"><span>Steps</span><input name="steps" inputmode="numeric" value="${g.steps}" /></label>
          <label class="c-field"><span>Calories</span><input name="kcal" inputmode="numeric" value="${g.kcal}" /></label>
          <label class="c-field"><span>Sleep (hours)</span><input name="sleep" inputmode="decimal" value="${g.sleep / 60}" /></label>
          <button class="c-btn ghost" type="submit">Save</button></form>
        <p class="muted small">Everyone is scored against their own goals, so a 10,000-step goal and a 6,000-step goal compete fairly.</p></section>
      <section class="c-card"><div class="c-card-head"><h2>Account</h2></div>
        ${circlesList}<div class="c-row-actions"><button class="c-btn ghost" data-add-circle>New or join another circle</button><button class="c-btn danger" data-leave>Leave circle</button></div></section>`;
  }

  function joinView() {
    const owner = members.find(m => m.owner) || members[0];
    return `<section class="c-card c-join"><div class="c-join-logo">${ICONS.logo}</div>
      <p class="muted">${esc(owner.name === 'You' ? 'Someone' : owner.name)} invited you to</p><h2 class="c-join-h">${esc(circle.name)}</h2>
      <div class="c-stack" aria-label="${members.length} members">${members.slice(0, 6).map(m => avatar(m)).join('')}${members.length > 6 ? `<span class="c-av md more">+${members.length - 6}</span>` : ''}</div>
      <ul class="c-checks"><li>Friends see your <b>daily averages</b>: steps, calories, sleep</li><li>You choose what to share, and can <b>leave any time</b></li><li>Heart rate and sleep stages <b>stay private</b></li></ul>
      <button class="c-btn wide" data-demo-join>Continue with Google</button><button class="c-btn ghost wide" data-demo-join>Continue with email</button>
      <p class="muted small">Preview only: nothing is created or sent from this screen.</p></section>`;
  }

  /* ---------- Render ---------- */
  const VIEW_FN = { board: boardView, factors: factorsView, member: memberView, circle: circleView, join: joinView, admin: adminView };
  function render() {
    route = parseRoute();
    if (live && route.view === 'join') { location.replace('#' + prefix + '/board'); return; }
    if (route.view === 'admin' && !live?.admin) { location.replace('#' + prefix + '/board'); return; }
    const old = new Map();
    if (lastView === 'board' && route.view === 'board') main.querySelectorAll('.c-row[data-id]').forEach(el => old.set(el.dataset.id, el.getBoundingClientRect().top));
    main.innerHTML = VIEW_FN[route.view]();
    main.className = 'c-main' + (dir ? (dir > 0 ? ' in-next' : ' in-prev') : '');
    dir = 0;
    root.querySelectorAll('.c-tab').forEach(t => t.classList.toggle('on', t.dataset.view === (route.view === 'member' || route.view === 'join' ? '' : route.view)));
    root.querySelector('#c-chip').innerHTML = `<span class="c-dot"></span>${esc(circle.name)} · ${members.length}`;
    root.querySelector('#c-chip').href = '#' + prefix + '/circle';
    root.querySelector('#c-me').innerHTML = avatar(me, 'sm');
    root.querySelector('#c-me').href = href({ view: 'member', id: me.id });
    // Rows glide to their new rank when the metric or period changes.
    if (old.size) main.querySelectorAll('.c-row[data-id]').forEach(el => {
      const was = old.get(el.dataset.id); if (was == null) return;
      const dy = was - el.getBoundingClientRect().top; if (Math.abs(dy) < 1) return;
      el.style.transition = 'none'; el.style.transform = `translateY(${dy}px)`; void el.offsetWidth;
      el.style.transition = 'transform .5s cubic-bezier(.2,.7,.2,1)'; el.style.transform = '';
    });
    main.querySelector('.c-chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    if (lastView !== route.view) window.scrollTo({ top: 0 });
    lastView = route.view;
    hideTip();
    if (live && route.view === 'circle') fillGoogle();
    if (live?.admin && route.view === 'admin') fillAdmin();
  }
  async function fillGoogle() {
    const box = root.querySelector('#c-google'); if (!box) return;
    try {
      const g = await live.googleStatus();
      if (!root.contains(box)) return;
      const needs = g?.last_error?.startsWith('reconnect_required');
      box.innerHTML = g
        ? `<div class="c-conn"><span class="c-dot ${needs ? 'warn' : 'ok'}"></span><span class="c-who"><b>${needs ? 'Reconnect needed' : 'Google Health connected'}</b><small>${g.last_sync_at ? 'Last synced ' + new Date(g.last_sync_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'First import running, check back in a minute'}</small></span></div>
           <div class="c-row-actions">${needs ? '<button class="c-btn" data-google-connect>Reconnect</button>' : '<button class="c-btn ghost" data-google-sync>Sync now</button>'}<button class="c-btn ghost" data-google-disconnect>Disconnect</button></div>`
        : '<button class="c-btn wide" data-google-connect>Connect Google Health</button>' + '<p class="c-gnote muted">Google will say <b>“Google hasn’t verified this app”</b>. That’s expected for a small private app. Tap <b>Advanced</b>, then <b>Go to … (unsafe)</b>, and approve the two read-only permissions.</p>';
    } catch (err) { box.innerHTML = `<p class="c-err">${esc(err.message)}</p>`; }
  }

  /* ---------- Admin page ---------- */
  function adminView() {
    return `<div class="c-admin"><section class="c-card"><div class="c-card-head"><h2>Accounts</h2><span class="muted" id="c-acc-count"></span></div>
        <p class="muted">Every account, the circles it is in, and what you can do. Removing someone from a circle keeps their account. Deleting an account removes the sign-in, numbers, Google connection and any circles it owns.</p>
        <ul class="c-accts" id="c-accounts"><li class="muted small">Loading…</li></ul></section>
      <section class="c-card"><div class="c-card-head"><h2>Enter a day</h2><span class="muted">${P.label('day', today)}</span></div>
        <p class="muted">For rare fixes only, such as a missed sync. Leave a box empty to keep what's there.</p>
        <form class="c-form grid" id="c-day" novalidate>
          <label class="c-field wide"><span>Person</span><select name="user" id="c-day-user"></select></label>
          <label class="c-field"><span>Date</span><input name="date" type="date" value="${today}" max="${today}" /></label>
          <label class="c-field"><span>Steps</span><input name="steps" inputmode="numeric" /></label>
          <label class="c-field"><span>Calories</span><input name="kcal" inputmode="numeric" /></label>
          <label class="c-field"><span>Sleep (hours)</span><input name="sleep" inputmode="decimal" /></label>
          <button class="c-btn" type="submit">Save</button></form></section></div>`;
  }
  async function fillAdmin() {
    const ul = root.querySelector('#c-accounts'); if (!ul) return;
    try {
      const [rows, mem] = await Promise.all([live.adminUsers(), live.adminMemberships()]);
      if (!root.contains(ul)) return;
      const byUser = new Map();
      for (const m of mem) { if (!byUser.has(m.user_id)) byUser.set(m.user_id, []); byUser.get(m.user_id).push(m); }
      root.querySelector('#c-acc-count').textContent = `${rows.length} account${rows.length === 1 ? '' : 's'}`;
      const sel = root.querySelector('#c-day-user'); if (sel) sel.innerHTML = rows.map(u => `<option value="${u.user_id}">${esc(u.display_name)}${u.is_admin ? ' (admin)' : ''}</option>`).join('');
      ul.innerHTML = rows.map(u => {
        const cs = byUser.get(u.user_id) || [];
        const chips = cs.length ? cs.map(c => `<li class="c-mchip"><span class="c-who"><b>${esc(c.circle_name)}</b><small>${c.role === 'owner' ? 'owner' : 'member'} · since ${new Date(c.joined_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</small></span>
            ${c.role === 'owner' || u.user_id === me.id ? `<span class="muted small">${c.role === 'owner' ? 'owner' : 'you'}</span>` : `<button class="c-btn ghost sm" data-remove="${u.user_id}" data-remove-name="${esc(u.display_name)}" data-remove-circle="${c.circle_id}" data-remove-circle-name="${esc(c.circle_name)}">Remove</button>`}</li>`).join('')
          : '<li class="muted small">Not in any circle</li>';
        return `<li class="c-acct"><div class="c-acct-top"><span class="c-who"><b>${esc(u.display_name)}${u.is_admin ? ' <span class="c-pill plain">admin</span>' : ''}${u.user_id === me.id ? ' <span class="c-pill">you</span>' : ''}</b>
            <small>${u.days} days${u.google ? ' · Google connected' : ''} · joined ${new Date(u.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</small></span>
            ${u.is_admin ? '' : `<button class="c-btn danger sm" data-del-user="${u.user_id}" data-del-name="${esc(u.display_name)}" data-del-owned="${u.owned_circles}">Delete account</button>`}</div>
          <ul class="c-mchips" aria-label="Circles">${chips}</ul></li>`;
      }).join('');
    } catch (err) { ul.innerHTML = `<li class="c-err">${esc(err.message)}</li>`; }
  }
  addEventListener('hashchange', render);

  /* ---------- Interactions ---------- */
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('show'), 2200); }
  function hideTip() { tip.classList.remove('show'); }
  function showTip(el) {
    const [title, ...rest] = el.dataset.tip.split('|');
    tip.innerHTML = `<b>${esc(title)}</b>${rest.map(l => `<span>${esc(l)}</span>`).join('')}`;
    tip.classList.add('show');
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)) + 'px';
    tip.style.top = Math.max(8, r.top - t.height - 8) + 'px';
  }
  // Hover tooltips are for a mouse. On touch, a tap shows one (see the click handler), and nothing here
  // changes the page on touch start: iPhone Safari drops the tap's click when a hover handler does.
  let touching = false;
  root.addEventListener('pointerdown', e => { touching = e.pointerType !== 'mouse'; });
  root.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('[data-tip]'); if (el) showTip(el); else hideTip(); });
  root.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); });
  root.addEventListener('focusout', hideTip);
  addEventListener('scroll', hideTip, { passive: true });

  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSwitch(); });
  root.addEventListener('click', async e => {
    const t = e.target;
    const swT = t.closest('[data-switch-toggle]');
    if (swT) { const m = root.querySelector('.cs-menu'); m.hidden = !m.hidden; swT.setAttribute('aria-expanded', String(!m.hidden)); return; }
    const swTo = t.closest('[data-switch-to]');
    if (swTo) { closeSwitch(); if (swTo.dataset.switchTo !== circle.id) live.switchTo(swTo.dataset.switchTo); return; }
    if (!t.closest('.cs')) closeSwitch();
    const tab = t.closest('a.c-tab');
    if (tab) { e.preventDefault(); const to = tab.getAttribute('href'); if (location.hash !== to) location.hash = to.slice(1); return; }
    const tipEl = t.closest('[data-tip]');
    if (touching) { if (tipEl) showTip(tipEl); else hideTip(); }
    const nav = t.closest('[data-nav]'); if (nav) return step(+nav.dataset.nav);
    if (t.closest('[data-theme-toggle]')) {
      const el = document.documentElement;
      const dark = (el.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')) === 'dark';
      el.dataset.theme = dark ? 'light' : 'dark';
      try { localStorage.setItem('circles.theme', el.dataset.theme); } catch { /* storage blocked */ }
      return;
    }
    const copy = t.closest('[data-copy]');
    if (copy) { try { await navigator.clipboard.writeText(copy.dataset.copy); toast('Invite link copied'); } catch { root.querySelector('.c-invite input')?.select(); toast('Press ⌘C to copy'); } return; }
    const share = t.closest('[data-native-share]');
    if (share) { if (navigator.share) navigator.share({ title: `Join ${circle.name} on Circles`, url: share.dataset.nativeShare }).catch(() => {}); else { try { await navigator.clipboard.writeText(share.dataset.nativeShare); } catch { /* ignore */ } toast('Invite link copied'); } return; }
    const sw = t.closest('[data-share]');
    if (sw) {
      const k = sw.dataset.share, on = !me.share[k];
      if (!on && FACTORS.filter(f => me.share[f.key]).length === 1) return toast('Share at least one thing to stay in the circle');
      me.share[k] = on; prepare(members); source.saveShare?.(me.share);
      render(); toast(on ? `Now sharing ${FACTOR[k].short.toLowerCase()}` : `${FACTOR[k].short} hidden from the circle`);
      if (live) live.setShare(me.share).catch(err => { me.share[k] = !on; prepare(members); render(); toast(err.message); });
      return;
    }
    if (t.closest('[data-leave]')) {
      dlg.innerHTML = `<form method="dialog"><h2>Leave ${esc(circle.name)}?</h2><p class="muted">Your numbers disappear from the board straight away. You can rejoin with an invite link.</p>
        <div class="c-row-actions end"><button class="c-btn ghost" value="cancel">Stay</button><button class="c-btn danger" value="leave">Leave</button></div></form>`;
      dlg.showModal();
      dlg.onclose = async () => { const v = dlg.returnValue; dlg.returnValue = ''; if (v !== 'leave') return; if (live) { try { await live.leave(); } catch (err) { toast(err.message); } } else toast('Demo only: nothing was changed'); };
      return;
    }
    const rm = live && t.closest('[data-remove]');
    if (rm) {
      const { remove: id, removeName: name, removeCircle: cid, removeCircleName: cname } = rm.dataset;
      dlg.innerHTML = `<form method="dialog"><h2>Remove ${esc(name)} from ${esc(cname || circle.name)}?</h2>
        <p class="muted">They disappear from this circle's boards straight away. Their account and numbers are kept, and they can rejoin with an invite link.</p>
        <div class="c-row-actions end"><button class="c-btn ghost" value="cancel">Cancel</button><button class="c-btn danger" value="remove">Remove</button></div></form>`;
      dlg.showModal();
      dlg.onclose = async () => {
        const v = dlg.returnValue; dlg.returnValue = ''; if (v !== 'remove') return;
        try { await live.removeMember(id, cid || undefined); toast(`${name} removed`); await live.refresh(); prepare(members); render(); } catch (err) { toast(err.message); }
      };
      return;
    }
    const del = live && t.closest('[data-del-user]');
    if (del) {
      const { delUser: id, delName: name, delOwned: owned } = del.dataset;
      dlg.innerHTML = `<form method="dialog"><h2>Delete ${esc(name)}?</h2>
        <p class="muted">This permanently removes their sign-in, all their numbers and their Google connection.${+owned ? ` They own ${owned} circle${owned === '1' ? '' : 's'}, which will be deleted for everyone in ${owned === '1' ? 'it' : 'them'}.` : ''} This cannot be undone.</p>
        <label class="c-field"><span>Type DELETE to confirm</span><input id="c-del-confirm" autocomplete="off" autocapitalize="characters" /></label>
        <div class="c-row-actions end"><button class="c-btn ghost" value="cancel">Cancel</button><button class="c-btn danger" value="delete" id="c-del-go" disabled>Delete account</button></div></form>`;
      dlg.querySelector('#c-del-confirm').addEventListener('input', ev => { dlg.querySelector('#c-del-go').disabled = ev.target.value.trim() !== 'DELETE'; });
      dlg.showModal();
      dlg.onclose = async () => {
        const v = dlg.returnValue; dlg.returnValue = ''; if (v !== 'delete') return;
        try { await live.adminDeleteUser(id); toast(`${name} deleted`); await live.refresh(); prepare(members); render(); } catch (err) { toast(err.message); }
      };
      return;
    }
    if (live && t.closest('[data-sign-out]')) return live.signOut();
    if (live && t.closest('[data-add-circle]')) return live.addCircle();
    if (live && t.closest('[data-google-connect]')) { try { await live.connectGoogle(); } catch (err) { toast(err.message); } return; }
    if (live && t.closest('[data-google-disconnect]')) { if (!confirm('Disconnect Google Health? Your past numbers stay, but new days stop arriving.')) return; try { await live.disconnectGoogle(); toast('Disconnected'); fillGoogle(); } catch (err) { toast(err.message); } return; }
    if (live && t.closest('[data-google-sync]')) { toast('Syncing…'); try { await live.syncGoogle(); await live.refresh(); prepare(members); toast('Up to date'); fillGoogle(); } catch (err) { toast(err.message); } return; }
    const mk = live && t.closest('[data-make-key]');
    if (mk) {
      if (await live.hasUploadKey() && !confirm('This replaces your current key, so anything using the old one stops working. Continue?')) return;
      try {
        const k = await live.createUploadKey(), url = INGEST_URL;
        root.querySelector('#c-keybox').innerHTML = `<p class="muted small">Copy this now. It is shown once.</p>
          <div class="c-invite"><input readonly value="${esc(k)}" aria-label="Upload key" /><button class="c-btn" data-copy="${esc(k)}">Copy key</button></div>
          <p class="muted small">Send a POST request to <code>${esc(url)}</code> with the header <code>x-upload-key</code> and a JSON body like <code>{"date":"${today}","steps":9000,"active":40,"kcal":520,"sleep":450}</code> (sleep in minutes).</p>`;
      } catch (err) { toast(err.message); }
      return;
    }
    if (t.closest('[data-demo-join]')) return toast('Preview only: sign-in is not connected yet');
  });

  // Swipe and arrow keys move through periods (like Vitals).
  let sx = 0, sy = 0;
  main.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  main.addEventListener('touchend', e => {
    if (e.target.closest('.c-chips, .c-cols')) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) step(dx > 0 ? -1 : 1);
  }, { passive: true });
  root.addEventListener('submit', async e => {
    if (!live) return;
    const f = e.target; if (f.id !== 'c-day' && f.id !== 'c-goals') return;
    e.preventDefault();
    const v = (n) => f.elements[n].value.trim(), num = (n) => (v(n) === '' ? undefined : Math.round(Number(v(n).replace(',', '.'))));
    try {
      if (f.id === 'c-day') {
        const day = { date: v('date'), steps: num('steps'), kcal: num('kcal'), sleep: v('sleep') === '' ? undefined : Math.round(Number(v('sleep').replace(',', '.')) * 60) };
        if (![day.steps, day.kcal, day.sleep].some(x => x != null)) return toast('Enter at least one number');
        if ([day.steps, day.kcal, day.sleep].some(x => x != null && (!Number.isFinite(x) || x < 0))) return toast('Numbers only, please');
        await live.adminSubmitDay({ ...day, user: v('user') }); await live.refresh(); prepare(members); render(); toast('Saved');
      } else {
        const goals = { steps: num('steps'), kcal: num('kcal'), sleep: Math.round(Number(v('sleep').replace(',', '.')) * 60) };
        if (Object.values(goals).some(x => !Number.isFinite(x) || x <= 0)) return toast('Goals must be numbers above zero');
        await live.saveGoals(goals, v('device') || undefined); await live.refresh(); prepare(members); render(); toast('Saved');
      }
    } catch (err) { toast(err.message); }
  });
  root.addEventListener('change', e => { if (live && e.target.id === 'c-switch') live.switchTo(e.target.value); });
  addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1);
  });

  // Opening Circles always lands on today. An old link or bookmark that points at an earlier week or day is reset to today;
  // switching period or date afterwards works as usual.
  if (/\/(day|week|month|all)(\/|\?|$)/.test(location.hash)) history.replaceState(null, '', href({ period: 'day', date: today }));
  render();
  // Pull down from the top of any screen to sync and reload everything.
  let lastSync = 0;
  pullToRefresh({
    isBlocked: () => !!document.querySelector('dialog[open]') || !!root.querySelector('.cs-menu:not([hidden])'),
    onRefresh: async () => {
      if (!live) { await new Promise(r => setTimeout(r, 400)); toast('Demo only: nothing to sync'); return; }
      try {
        if (Date.now() - lastSync > 30000) { // ask Google for fresh numbers, but not more than every 30 s
          lastSync = Date.now();
          await Promise.race([live.syncGoogle().catch(() => {}), new Promise(r => setTimeout(r, 20000))]);
        }
        await live.refresh(); prepare(members); render(); toast('Up to date');
      } catch { toast('Couldn’t refresh. Check your connection'); }
    },
  });

  const back = new URLSearchParams(location.hash.split('?')[1] || '').get('google');
  if (live && back) {
    const msg = { connected: 'Google Health connected. Importing your days…', partial: 'Connected, but some permissions were not granted', expired: 'That took too long. Please try again', failed: 'Could not connect. Please try again', access_denied: 'Connection cancelled' }[back] || 'Google connection: ' + back;
    history.replaceState(null, '', location.pathname + location.search + '#/circle'); setTimeout(() => toast(msg), 400);
    if (back === 'connected') setTimeout(async () => { try { await live.refresh(); prepare(members); render(); } catch { /* ignore */ } }, 20000);
  }
}
