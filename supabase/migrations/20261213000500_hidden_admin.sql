-- Admin accounts are invisible to everyone else: not on the boards, not in member lists, not in member counts.
-- (An admin still sees itself, so its own screens work.)
create or replace function public.circle_members(p_circle uuid)
returns table (user_id uuid, display_name text, device text, role text, joined_at timestamptz, share jsonb, goals jsonb)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.display_name, p.device, m.role, m.joined_at, m.share, p.goals
  from public.members m join public.profiles p on p.user_id = m.user_id
  where m.circle_id = p_circle and private.is_member(p_circle) and (not p.is_admin or m.user_id = auth.uid())
  order by m.joined_at;
$$;

create or replace function public.circle_days(p_circle uuid, p_from date, p_to date)
returns table (user_id uuid, date date, steps int, active int, kcal int, sleep int)
language sql stable security definer set search_path = '' as $$
  select d.user_id, d.date,
    case when coalesce((m.share ->> 'steps')::boolean, true)  then d.steps  end,
    case when coalesce((m.share ->> 'active')::boolean, true) then d.active end,
    case when coalesce((m.share ->> 'kcal')::boolean, true)   then d.kcal   end,
    case when coalesce((m.share ->> 'sleep')::boolean, true)  then d.sleep  end
  from public.members m
  join public.profiles p on p.user_id = m.user_id
  join public.daily_summaries d on d.user_id = m.user_id
  where m.circle_id = p_circle and private.is_member(p_circle)
    and (not p.is_admin or m.user_id = auth.uid())
    and d.date between p_from and least(p_to, p_from + 800)
  order by d.date, d.user_id;
$$;

create or replace function public.my_circles()
returns table (id uuid, name text, code text, role text, member_count bigint, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.code, m.role,
    (select count(*) from public.members x join public.profiles p on p.user_id = x.user_id where x.circle_id = c.id and not p.is_admin),
    c.created_at
  from public.members m join public.circles c on c.id = m.circle_id
  where m.user_id = auth.uid() order by m.joined_at;
$$;
