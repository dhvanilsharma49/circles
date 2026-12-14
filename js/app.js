// Live Circles: sign in → create or join a circle → the circle UI (circles.js) on real data.
import { createSupabaseSource } from './data-supabase.js?v=640145df';
import { mountCircles } from './circles.js?v=640145df';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=640145df';
import { esc, ICONS } from './ui.js?v=640145df';

const KEY_PENDING = 'circles.pendingCode', KEY_CIRCLE = 'circles.circle';
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage blocked */ } },
};
const inviteCode = () => (location.hash.match(/^#\/join\/([a-z0-9-]{3,60})/i) || [])[1]?.toLowerCase();

export async function startLive(root) {
  const source = createSupabaseSource(SUPABASE_URL, SUPABASE_KEY);
  root.classList.add('c-gate-root');

  // An invite link remembers its code through sign-in.
  const fromLink = inviteCode();
  if (fromLink) store.set(KEY_PENDING, fromLink);

  const user = await source.session().catch(() => null);
  if (!user) return authScreen(root, source);
  return afterSignIn(root, source);
}

async function afterSignIn(root, source) {
  const pending = store.get(KEY_PENDING);
  const hasProfile = await source.hasProfile();
  if (!hasProfile) return nameScreen(root, source);

  if (pending) {
    store.set(KEY_PENDING, null);
    try { const c = await source.joinCircle(pending); store.set(KEY_CIRCLE, c.id); history.replaceState(null, '', location.pathname + '#/board'); }
    catch (e) { return startScreen(root, source, [], e.message); }
  }
  const circles = await source.myCircles();
  if (!circles.length || store.get('circles.showStart') === '1') return startScreen(root, source, circles);
  const wanted = store.get(KEY_CIRCLE);
  const chosen = circles.find(c => c.id === wanted) || circles[0];
  store.set(KEY_CIRCLE, chosen.id);
  return openCircle(root, source, chosen.id, circles);
}

async function openCircle(root, source, id, circles) {
  root.classList.remove('c-gate-root');
  root.innerHTML = '<p class="c-loading">Loading your circle…</p>';
  let data;
  try { data = await source.loadCircle(id); } catch (e) { store.set(KEY_CIRCLE, null); return startScreen(root, source, circles, e.message); }
  const admin = await source.isAdmin().catch(() => false);
  const live = {
    admin,
    circles: data.circles,
    switchTo(cid) { store.set(KEY_CIRCLE, cid); location.hash = '#/board'; location.reload(); },
    removeMember: (uid, cid = id) => source.removeMember(cid, uid),
    adminMemberships: () => source.adminMemberships(),
    async setShare(share) { await source.setShare(id, share); },
    async leave() { await source.leaveCircle(id); store.set(KEY_CIRCLE, null); location.hash = '#/board'; location.reload(); },
    async signOut() { await source.signOut(); store.set(KEY_CIRCLE, null); location.hash = ''; location.reload(); },
    addCircle() { store.set(KEY_CIRCLE, null); store.set('circles.showStart', '1'); location.hash = '#/board'; location.reload(); },
    googleStatus: () => source.googleStatus(),
    async connectGoogle() { const r = await source.googleCall('google-oauth', { action: 'start', tz: Intl.DateTimeFormat().resolvedOptions().timeZone }); location.href = r.url; },
    disconnectGoogle: () => source.googleCall('google-oauth', { action: 'disconnect' }),
    syncGoogle: () => source.googleCall('google-sync', {}),
    isAdmin: () => source.isAdmin(), adminUsers: () => source.adminUsers(), adminDeleteUser: (id) => source.adminDeleteUser(id), adminSubmitDay: (d) => source.adminSubmitDay(d),
    createUploadKey: () => source.createUploadKey(),
    hasUploadKey: () => source.hasUploadKey(),
    async refresh() { const fresh = await source.loadCircle(id); data.members.splice(0, data.members.length, ...fresh.members); },
    saveGoals: (goals) => source.setProfile({ name: data.members.find(m => m.me).name, goals }),
  };
  if (!location.hash || /^#\/join/.test(location.hash)) location.hash = '#/board';
  mountCircles(root, { source: { circle: data.circle, members: data.members, live, saveShare: null } });
}

/* ---------- Screens ---------- */
function shell(root, inner) {
  root.innerHTML = `<div class="c-gate"><div class="c-gate-card">
    <div class="c-join-logo">${ICONS.logo}</div><h1 class="c-gate-h">Circles</h1>${inner}</div></div>`;
  return root.querySelector('.c-gate-card');
}
const field = (id, label, attrs = '') => `<label class="c-field"><span>${label}</span><input id="${id}" ${attrs} /></label>`;
function busy(btn, on, label) { btn.disabled = on; if (label) btn.textContent = on ? '…' : label; }
function showErr(card, msg) { let el = card.querySelector('.c-err'); if (!el) { el = document.createElement('p'); el.className = 'c-err'; el.setAttribute('role', 'alert'); card.querySelector('form').append(el); } el.textContent = msg; }

function authScreen(root, source, mode = 'in') {
  const joining = store.get(KEY_PENDING);
  const up = mode === 'up';
  const card = shell(root, `
    <p class="muted c-gate-sub">${joining ? 'You were invited to a circle. Sign in to join it.' : 'See how you and your friends are doing, using daily averages only.'}</p>
    <form class="c-form" novalidate>
      ${up ? field('name', 'Your name', 'autocomplete="nickname" maxlength="30" placeholder="What friends will see"') : ''}
      ${field('email', 'Username', `autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20" ${up ? 'placeholder="Letters, numbers, . or _"' : ''}`)}
      ${field('pw', 'Password', `type="password" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="${up ? 'At least 8 characters' : ''}"`)}
      <button class="c-btn wide" type="submit">${up ? 'Create account' : 'Sign in'}</button>
    </form>
    <p class="muted small">${up ? 'Already have an account?' : 'New here?'} <a href="#" data-switch>${up ? 'Sign in' : 'Create an account'}</a></p>
    <ul class="c-checks c-gate-points"><li>Only <b>daily averages</b>: steps, active minutes, calories, sleep</li><li>You choose what to share, and can <b>leave any time</b></li></ul>`);
  card.querySelector('[data-switch]').onclick = (e) => { e.preventDefault(); authScreen(root, source, up ? 'in' : 'up'); };
  card.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = card.querySelector('button[type=submit]'), v = (id) => card.querySelector('#' + id)?.value.trim() ?? '';
    const email = v('email'), pw = card.querySelector('#pw').value, name = v('name');
    if (up && !name) return showErr(card, 'Add your name');
    if (!/^[A-Za-z0-9_.]{3,20}$/.test(email)) return showErr(card, up ? 'Username: 3–20 letters, numbers, . or _' : 'Enter your username');
    if (pw.length < (up ? 8 : 1)) return showErr(card, up ? 'Use at least 8 characters' : 'Enter your password');
    busy(btn, true);
    try { up ? await source.signUp(email, pw, name) : await source.signIn(email, pw); await afterSignIn(root, source); }
    catch (err) { showErr(card, /invalid login/i.test(err.message) ? 'That username and password do not match' : err.message); busy(btn, false, up ? 'Create account' : 'Sign in'); }
  };
  card.querySelector('input')?.focus();
}

function nameScreen(root, source) {
  const card = shell(root, `<p class="muted c-gate-sub">What should friends call you?</p>
    <form class="c-form" novalidate>${field('name', 'Your name', 'autocomplete="nickname" maxlength="30"')}<button class="c-btn wide" type="submit">Continue</button></form>`);
  card.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const name = card.querySelector('#name').value.trim(); if (!name) return showErr(card, 'Add your name');
    try { await source.setProfile({ name }); await afterSignIn(root, source); } catch (err) { showErr(card, err.message); }
  };
  card.querySelector('input').focus();
}

function startScreen(root, source, circles, problem = '') {
  const card = shell(root, `<p class="muted c-gate-sub">${circles.length ? 'Add another circle' : 'Start a circle for your friends, or join one with an invite.'}</p>
    ${problem ? `<p class="c-err" role="alert">${esc(problem)}</p>` : ''}
    <form class="c-form" data-kind="create" novalidate><h2 class="c-gate-h2">Create a circle</h2>
      ${field('cname', 'Circle name', 'maxlength="40" placeholder="Gym Crew"')}<button class="c-btn wide" type="submit">Create</button></form>
    <div class="c-or"><span>or</span></div>
    <form class="c-form" data-kind="join" novalidate><h2 class="c-gate-h2">Join with an invite</h2>
      ${field('code', 'Invite code or link', 'autocapitalize="off" autocomplete="off" placeholder="gym-crew-1a2b3"')}<button class="c-btn ghost wide" type="submit">Join</button></form>
    ${circles.length ? '<p class="muted small"><a href="#" data-back>Back to my circles</a></p>' : '<p class="muted small"><a href="#" data-out>Sign out</a></p>'}`);
  card.querySelector('[data-out]')?.addEventListener('click', async (e) => { e.preventDefault(); await source.signOut(); location.reload(); });
  card.querySelector('[data-back]')?.addEventListener('click', (e) => { e.preventDefault(); store.set('circles.showStart', null); location.reload(); });
  card.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target, btn = form.querySelector('button');
    try {
      busy(btn, true);
      let c;
      if (form.dataset.kind === 'create') { const n = card.querySelector('#cname').value.trim(); if (!n) throw new Error('Name your circle'); c = await source.createCircle(n); }
      else { const raw = card.querySelector('#code').value.trim(); const code = (raw.match(/join\/([a-z0-9-]+)/i)?.[1] || raw).toLowerCase(); if (!code) throw new Error('Paste an invite code or link'); c = await source.joinCircle(code); }
      store.set(KEY_CIRCLE, c.id); store.set('circles.showStart', null); history.replaceState(null, '', location.pathname + '#/board');
      await afterSignIn(root, source);
    } catch (err) { showErr(card, err.message); busy(btn, false, form.dataset.kind === 'create' ? 'Create' : 'Join'); }
  });
}

// Exposed so the screenshot page can render these screens on their own.
export { authScreen, startScreen };
