-- Stable order so the app can page through results; and a way to add your own day by hand.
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
    and d.date between p_from and least(p_to, p_from + 800)
  order by d.date, d.user_id;
$$;

create or replace function public.submit_day(p_date date, p_steps int default null, p_active int default null, p_kcal int default null, p_sleep int default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_date > current_date + 1 or p_date < date '2015-01-01' then raise exception 'That date is out of range'; end if;
  insert into public.daily_summaries (user_id, date, steps, active, kcal, sleep, source)
  values (auth.uid(), p_date, p_steps, p_active, p_kcal, p_sleep, 'manual')
  on conflict (user_id, date) do update set
    steps = coalesce(excluded.steps, public.daily_summaries.steps), active = coalesce(excluded.active, public.daily_summaries.active),
    kcal = coalesce(excluded.kcal, public.daily_summaries.kcal),     sleep = coalesce(excluded.sleep, public.daily_summaries.sleep),
    source = 'manual', updated_at = now();
end $$;
revoke all on function public.submit_day(date,int,int,int,int) from public, anon;
grant execute on function public.submit_day(date,int,int,int,int) to authenticated;
