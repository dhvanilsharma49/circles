-- Manual entry is for an admin only (rare fixes). Users get numbers in through connected sources.
alter table public.profiles add column if not exists is_admin boolean not null default false;
-- Clients cannot change is_admin: set_profile never touches it and profiles has no update policy.

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where user_id = auth.uid()), false);
$$;

create or replace function public.admin_submit_day(p_user uuid, p_date date, p_steps int default null, p_active int default null, p_kcal int default null, p_sleep int default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_date > current_date + 1 or p_date < date '2015-01-01' then raise exception 'That date is out of range'; end if;
  insert into public.daily_summaries (user_id, date, steps, active, kcal, sleep, source)
  values (p_user, p_date, p_steps, p_active, p_kcal, p_sleep, 'admin')
  on conflict (user_id, date) do update set
    steps = coalesce(excluded.steps, public.daily_summaries.steps), active = coalesce(excluded.active, public.daily_summaries.active),
    kcal = coalesce(excluded.kcal, public.daily_summaries.kcal), sleep = coalesce(excluded.sleep, public.daily_summaries.sleep),
    source = 'admin', updated_at = now();
end $$;

-- Regular users can no longer type their own numbers in.
drop function if exists public.submit_day(date,int,int,int,int);

do $$ declare f text; begin
  foreach f in array array['is_admin()', 'admin_submit_day(uuid,date,int,int,int,int)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
