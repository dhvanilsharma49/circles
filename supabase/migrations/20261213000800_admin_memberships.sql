-- Admin: which circle(s) each account belongs to.
create or replace function public.admin_memberships()
returns table (user_id uuid, circle_id uuid, circle_name text, role text, joined_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query select m.user_id, c.id, c.name, m.role, m.joined_at
    from public.members m join public.circles c on c.id = m.circle_id order by c.name, m.joined_at;
end $$;
revoke all on function public.admin_memberships() from public, anon;
grant execute on function public.admin_memberships() to authenticated;
