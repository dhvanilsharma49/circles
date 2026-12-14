// Live data for Circles. Everything cross-user goes through the database's membership-checked functions,
// so this file never touches another person's rows directly. Returns the same member shape as data-demo.js.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { addDays, todayIso } from './periods.js?v=640145df';

const PAGE = 1000;
const HISTORY_DAYS = 400;

const asEmail = (u) => `${String(u).trim().toLowerCase()}@circles-users.app`;

export function createSupabaseSource(url, key) {
  const sb = createClient(url, key);
  const this_call = async (fn, body) => {
    const { data, error } = await sb.functions.invoke(fn, { body });
    if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch { /* keep */ } throw new Error(m); }
    return data;
  };
  let uid = null;

  const fail = (error) => { throw new Error(error.message || String(error)); };
  async function rpc(fn, args) { const { data, error } = await sb.rpc(fn, args); if (error) fail(error); return data; }
  async function pages(fn, args) {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await sb.rpc(fn, args).range(from, from + PAGE - 1);
      if (error) fail(error);
      rows.push(...data);
      if (data.length < PAGE) return rows;
    }
  }

  return {
    /* ----- account ----- */
    async session() {
      const { data } = await sb.auth.getSession();
      if (!data.session) return null;
      const { error } = await sb.auth.getUser(); // confirm the stored session still exists on the server
      if (error) { await sb.auth.signOut({ scope: 'local' }); return null; }
      uid = data.session.user.id;
      return data.session.user;
    },
    // People sign in with a username; Supabase needs an email-shaped id, so it is derived (no email is ever sent).
    async signUp(username, password, name) {
      const { data, error } = await sb.auth.signUp({ email: asEmail(username), password });
      if (error) fail(error);
      if (!data.session) throw new Error('Check your email to finish creating your account.');
      uid = data.session.user.id;
      await rpc('set_profile', { p_name: name });
    },
    async signIn(username, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email: asEmail(username), password });
      if (error) fail(error);
      uid = data.session.user.id;
    },
    async signOut() { await sb.auth.signOut({ scope: 'local' }); },
    async hasProfile() {
      const { data, error } = await sb.from('profiles').select('user_id').maybeSingle();
      if (error) fail(error);
      return !!data;
    },
    setProfile: ({ name, device, goals }) => rpc('set_profile', { p_name: name, p_device: device, p_goals: goals }),

    /* ----- circles ----- */
    myCircles: () => rpc('my_circles'),
    async createCircle(name, display) { const r = await rpc('create_circle', { p_name: name, p_display: display || null }); return r[0]; },
    async joinCircle(code, display) { const r = await rpc('join_circle', { p_code: code, p_display: display || null }); return r[0]; },
    leaveCircle: (id) => rpc('leave_circle', { p_circle: id }),
    removeMember: (circle, user) => rpc('remove_member', { p_circle: circle, p_user: user }),
    setShare: (id, share) => rpc('set_share', { p_circle: id, p_share: share }),

    /* ----- your numbers ----- */
    async googleStatus() { const r = await rpc('google_status'); return r[0] || null; },
    async googleCall(fn, body) {
      const { data, error } = await sb.functions.invoke(fn, { body });
      if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch { /* keep */ } throw new Error(m); }
      return data;
    },
    isAdmin: () => rpc('is_admin'),
    adminUsers: () => rpc('admin_list_users'),
    adminMemberships: () => rpc('admin_memberships'),
    adminDeleteUser: (user) => this_call('admin-users', { action: 'delete', user }),
    adminSubmitDay: ({ user, date, steps, active, kcal, sleep }) => rpc('admin_submit_day', { p_user: user, p_date: date, p_steps: steps ?? null, p_active: active ?? null, p_kcal: kcal ?? null, p_sleep: sleep ?? null }),
    createUploadKey: () => rpc('create_upload_key'),
    hasUploadKey: () => rpc('has_upload_key'),

    /* ----- one circle, in the shape the UI expects ----- */
    async loadCircle(id) {
      const today = todayIso();
      const [circles, people, days] = await Promise.all([
        rpc('my_circles'),
        rpc('circle_members', { p_circle: id }),
        pages('circle_days', { p_circle: id, p_from: addDays(today, -HISTORY_DAYS), p_to: today }),
      ]);
      const info = circles.find(c => c.id === id);
      if (!info) throw new Error('You are not in that circle');
      const byUser = new Map();
      for (const d of days) {
        if (!byUser.has(d.user_id)) byUser.set(d.user_id, new Map());
        byUser.get(d.user_id).set(d.date, { steps: d.steps, active: d.active, kcal: d.kcal, sleep: d.sleep });
      }
      const members = people.map(p => ({
        id: p.user_id, name: p.display_name, device: p.device || 'Not set', me: p.user_id === uid, owner: p.role === 'owner',
        goals: { steps: p.goals.steps, active: p.goals.active, kcal: p.goals.kcal, sleep: p.goals.sleep },
        share: { steps: true, active: true, kcal: true, sleep: true, ...p.share },
        days: byUser.get(p.user_id) || new Map(),
        joinedOn: p.joined_at.slice(0, 10),
      }));
      return { circle: { id, name: info.name, code: info.code, created: info.created_at.slice(0, 10) }, members, circles };
    },
  };
}
