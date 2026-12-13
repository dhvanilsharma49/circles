-- Circles: friend groups that see each other's DAILY averages only (steps, active minutes, calories, sleep).
-- Privacy model: tables are readable only by their owner. Everything cross-user goes through the
-- SECURITY DEFINER functions below, which check circle membership and blank out anything a person switched off.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

/* ---------- Tables ---------- */
create table public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 30),
  device       text check (char_length(device) <= 30),
  goals        jsonb not null default '{"steps":10000,"active":45,"kcal":600,"sleep":480}',
  created_at   timestamptz not null default now()
);

create table public.circles (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 40),
  code       text not null unique,
  owner_id   uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.members (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'member')),
  share     jsonb not null default '{"steps":true,"active":true,"kcal":true,"sleep":true}',
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index on public.members (user_id);

create table public.daily_summaries (
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null,
  steps      integer check (steps between 0 and 200000),
  active     integer check (active between 0 and 1440),   -- minutes
  kcal       integer check (kcal between 0 and 20000),    -- active calories
  sleep      integer check (sleep between 0 and 1440),    -- minutes asleep
  source     text,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- Personal upload keys (for Apple Shortcuts / Health Auto Export). Only a hash is stored.
create table public.upload_keys (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  key_hash   text not null unique,
  created_at timestamptz not null default now()
);

/* ---------- Row-level security: owner only. Writes to summaries come from the ingest function. ---------- */
alter table public.profiles        enable row level security;
alter table public.circles         enable row level security;
alter table public.members         enable row level security;
alter table public.daily_summaries enable row level security;
alter table public.upload_keys     enable row level security;

create policy "own profile"   on public.profiles        for select using (user_id = (select auth.uid()));
create policy "own summaries" on public.daily_summaries for select using (user_id = (select auth.uid()));
create policy "own membership" on public.members        for select using (user_id = (select auth.uid()));
create policy "own membership removal" on public.members for delete using (user_id = (select auth.uid()));
-- no policy on upload_keys: clients never read it

create or replace function private.is_member(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where circle_id = c and user_id = auth.uid());
$$;
create policy "circles I belong to" on public.circles for select using (private.is_member(id));

grant select on public.profiles, public.circles, public.members, public.daily_summaries to authenticated;
grant delete on public.members to authenticated;
grant all on public.profiles, public.circles, public.members, public.daily_summaries, public.upload_keys to service_role;
revoke all on public.upload_keys from anon, authenticated;
revoke all on public.profiles, public.circles, public.members, public.daily_summaries from anon;
grant execute on function private.is_member(uuid) to authenticated;
revoke all on function private.is_member(uuid) from public, anon;

/* ---------- Helpers ---------- */
create or replace function private.clean_share(s jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare k text; out jsonb := '{}'; any_on boolean := false;
begin
  foreach k in array array['steps','active','kcal','sleep'] loop
    out := out || jsonb_build_object(k, coalesce((s ->> k)::boolean, true));
    if coalesce((s ->> k)::boolean, true) then any_on := true; end if;
  end loop;
  if not any_on then raise exception 'Share at least one thing'; end if;
  return out;
end $$;

create or replace function private.new_code(n text)
returns text language plpgsql volatile set search_path = '' as $$
declare base text := trim(both '-' from regexp_replace(lower(n), '[^a-z0-9]+', '-', 'g')); c text;
begin
  if base = '' then base := 'circle'; end if;
  base := left(base, 20);
  loop
    c := base || '-' || substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 5);
    exit when not exists (select 1 from public.circles where code = c);
  end loop;
  return c;
end $$;

/* ---------- API (called with supabase.rpc) ---------- */
create or replace function public.set_profile(p_name text, p_device text default null, p_goals jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare g jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_goals is not null then
    g := jsonb_build_object(
      'steps',  greatest(1000, least(50000, coalesce((p_goals ->> 'steps')::int, 10000))),
      'active', greatest(5,    least(300,   coalesce((p_goals ->> 'active')::int, 45))),
      'kcal',   greatest(50,   least(3000,  coalesce((p_goals ->> 'kcal')::int, 600))),
      'sleep',  greatest(240,  least(720,   coalesce((p_goals ->> 'sleep')::int, 480))));
  end if;
  insert into public.profiles (user_id, display_name, device, goals)
  values (auth.uid(), left(trim(p_name), 30), left(trim(p_device), 30), coalesce(g, '{"steps":10000,"active":45,"kcal":600,"sleep":480}'))
  on conflict (user_id) do update set
    display_name = coalesce(nullif(left(trim(p_name), 30), ''), public.profiles.display_name),
    device = coalesce(left(trim(p_device), 30), public.profiles.device),
    goals = coalesce(g, public.profiles.goals);
end $$;

create or replace function public.create_circle(p_name text, p_display text)
returns table (id uuid, code text) language plpgsql security definer set search_path = '' as $$
declare c public.circles;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if (select count(*) from public.circles where owner_id = auth.uid()) >= 5 then raise exception 'You can own up to 5 circles'; end if;
  perform public.set_profile(p_display);
  insert into public.circles (name, code, owner_id) values (left(trim(p_name), 40), private.new_code(p_name), auth.uid()) returning * into c;
  insert into public.members (circle_id, user_id, role) values (c.id, auth.uid(), 'owner');
  return query select c.id, c.code;
end $$;

create or replace function public.join_circle(p_code text, p_display text default null)
returns table (id uuid, name text) language plpgsql security definer set search_path = '' as $$
declare c public.circles;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into c from public.circles where code = lower(trim(p_code));
  if not found then raise exception 'That invite code was not found'; end if;
  if (select count(*) from public.members where circle_id = c.id) >= 50 then raise exception 'This circle is full'; end if;
  if p_display is not null and trim(p_display) <> '' then perform public.set_profile(p_display); end if;
  if not exists (select 1 from public.profiles where user_id = auth.uid()) then raise exception 'Add your name first'; end if;
  insert into public.members (circle_id, user_id) values (c.id, auth.uid()) on conflict do nothing;
  return query select c.id, c.name;
end $$;

create or replace function public.leave_circle(p_circle uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare next_owner uuid;
begin
  delete from public.members where circle_id = p_circle and user_id = auth.uid();
  if not found then return; end if;
  select user_id into next_owner from public.members where circle_id = p_circle order by joined_at limit 1;
  if next_owner is null then
    delete from public.circles where id = p_circle;
  else
    update public.members set role = 'owner' where circle_id = p_circle and user_id = next_owner
      and not exists (select 1 from public.members where circle_id = p_circle and role = 'owner');
    update public.circles set owner_id = next_owner where id = p_circle and owner_id = auth.uid();
  end if;
end $$;

create or replace function public.my_circles()
returns table (id uuid, name text, code text, role text, member_count bigint, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.code, m.role, (select count(*) from public.members x where x.circle_id = c.id), c.created_at
  from public.members m join public.circles c on c.id = m.circle_id
  where m.user_id = auth.uid() order by m.joined_at;
$$;

create or replace function public.circle_members(p_circle uuid)
returns table (user_id uuid, display_name text, device text, role text, joined_at timestamptz, share jsonb, goals jsonb)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.display_name, p.device, m.role, m.joined_at, m.share, p.goals
  from public.members m join public.profiles p on p.user_id = m.user_id
  where m.circle_id = p_circle and private.is_member(p_circle)
  order by m.joined_at;
$$;

-- Daily numbers for everyone in the circle. Anything a person switched off comes back as null.
create or replace function public.circle_days(p_circle uuid, p_from date, p_to date)
returns table (user_id uuid, date date, steps int, active int, kcal int, sleep int)
language sql stable security definer set search_path = '' as $$
  select d.user_id, d.date,
    case when coalesce((m.share ->> 'steps')::boolean, true)  then d.steps  end,
    case when coalesce((m.share ->> 'active')::boolean, true) then d.active end,
    case when coalesce((m.share ->> 'kcal')::boolean, true)   then d.kcal   end,
    case when coalesce((m.share ->> 'sleep')::boolean, true)  then d.sleep  end
  from public.members m join public.daily_summaries d on d.user_id = m.user_id
  where m.circle_id = p_circle and private.is_member(p_circle)
    and d.date between p_from and least(p_to, p_from + 800);
$$;

create or replace function public.set_share(p_circle uuid, p_share jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.members set share = private.clean_share(p_share) where circle_id = p_circle and user_id = auth.uid();
end $$;

create or replace function public.create_upload_key()
returns text language plpgsql security definer set search_path = '' as $$
declare k text := 'cu_' || encode(extensions.gen_random_bytes(24), 'hex');
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.upload_keys (user_id, key_hash) values (auth.uid(), encode(extensions.digest(k, 'sha256'), 'hex'))
  on conflict (user_id) do update set key_hash = excluded.key_hash, created_at = now();
  return k;   -- shown once; only the hash is kept
end $$;

create or replace function public.has_upload_key()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.upload_keys where user_id = auth.uid());
$$;

create or replace function public.delete_my_data()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.daily_summaries where user_id = auth.uid();
  delete from public.upload_keys where user_id = auth.uid();
end $$;

-- Only signed-in users call the API; helpers stay private.
do $$ declare f text; begin
  foreach f in array array[
    'set_profile(text,text,jsonb)', 'create_circle(text,text)', 'join_circle(text,text)', 'leave_circle(uuid)', 'my_circles()',
    'circle_members(uuid)', 'circle_days(uuid,date,date)', 'set_share(uuid,jsonb)', 'create_upload_key()', 'has_upload_key()', 'delete_my_data()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function private.clean_share(jsonb), private.new_code(text) from public, anon, authenticated;
