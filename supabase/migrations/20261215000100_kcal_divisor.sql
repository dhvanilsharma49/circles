-- Per-account calorie scale. Some devices (a Fitbit, for one) report active calories about 2x higher than an Apple Watch,
-- so an account can be given a divisor to put its calories on the same scale as the rest of the circle.
-- The stored numbers are never changed: the divisor is applied when days are read, and 1 means "no change".
-- Clients cannot set it (profiles has no update policy and set_profile never touches it); it is set by the owner of the project.
alter table public.profiles add column if not exists kcal_divisor numeric(4,2) not null default 1 check (kcal_divisor between 1 and 10);

create or replace function public.circle_days(p_circle uuid, p_from date, p_to date)
returns table (user_id uuid, date date, steps int, active int, kcal int, sleep int)
language sql stable security definer set search_path = '' as $$
  select d.user_id, d.date,
    case when coalesce((m.share ->> 'steps')::boolean, true)  then d.steps  end,
    case when coalesce((m.share ->> 'active')::boolean, true) then d.active end,
    case when coalesce((m.share ->> 'kcal')::boolean, true)   then round(d.kcal / p.kcal_divisor)::int end,
    case when coalesce((m.share ->> 'sleep')::boolean, true)  then d.sleep  end
  from public.members m
  join public.profiles p on p.user_id = m.user_id
  join public.daily_summaries d on d.user_id = m.user_id
  where m.circle_id = p_circle and private.is_member(p_circle)
    and (not p.is_admin or m.user_id = auth.uid())
    and d.date between p_from and least(p_to, p_from + 800)
  order by d.date, d.user_id;
$$;
