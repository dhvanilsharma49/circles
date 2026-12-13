-- Google Health connection: tokens are server-only. Friends connect once; a scheduled job pulls their daily totals.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.google_connections (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  refresh_token      text not null,
  scopes             text,
  tz                 text not null default 'UTC',
  connected_at       timestamptz not null default now(),
  last_sync_at       timestamptz,
  last_error         text,
  backfilled_to      date,
  refresh_expires_at timestamptz
);
create table public.oauth_states (
  state      text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  tz         text not null default 'UTC',
  created_at timestamptz not null default now()
);
alter table public.google_connections enable row level security;
alter table public.oauth_states enable row level security;
revoke all on public.google_connections, public.oauth_states from anon, authenticated;
grant all on public.google_connections, public.oauth_states to service_role;

-- What the app may know (never the token).
create or replace function public.google_status()
returns table (connected boolean, connected_at timestamptz, last_sync_at timestamptz, last_error text)
language sql stable security definer set search_path = '' as $$
  select true, connected_at, last_sync_at, last_error from public.google_connections where user_id = auth.uid();
$$;
revoke all on function public.google_status() from public, anon;
grant execute on function public.google_status() to authenticated;

-- Write Google's numbers without wiping anything an admin or another source already filled in.
create or replace function public.merge_days(p_user uuid, p_rows jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.daily_summaries (user_id, date, steps, active, kcal, sleep, source)
  select p_user, (r ->> 'date')::date, (r ->> 'steps')::int, (r ->> 'active')::int, (r ->> 'kcal')::int, (r ->> 'sleep')::int, 'google-health'
  from jsonb_array_elements(p_rows) r
  on conflict (user_id, date) do update set
    steps = coalesce(excluded.steps, public.daily_summaries.steps), active = coalesce(excluded.active, public.daily_summaries.active),
    kcal = coalesce(excluded.kcal, public.daily_summaries.kcal),     sleep = coalesce(excluded.sleep, public.daily_summaries.sleep),
    source = 'google-health', updated_at = now();
$$;
revoke all on function public.merge_days(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.merge_days(uuid, jsonb) to service_role;

-- Scheduler key lives in the database's Vault; it never appears in files or git.
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'sync_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'sync_key', 'Key the scheduler uses to call google-sync');
  end if;
end $$;
create or replace function public.sync_key() returns text language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'sync_key';
$$;
revoke all on function public.sync_key() from public, anon, authenticated;
grant execute on function public.sync_key() to service_role;

select cron.unschedule('google-sync') where exists (select 1 from cron.job where jobname = 'google-sync');
select cron.schedule('google-sync', '*/15 * * * *', $job$
  select net.http_post(
    url := 'https://hpxonpzqwaddhhoydpeg.supabase.co/functions/v1/google-sync',
    headers := jsonb_build_object('content-type', 'application/json', 'x-sync-key', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_key')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
$job$);
