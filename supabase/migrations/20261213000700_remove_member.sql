-- Remove someone from a circle (they keep their account). Allowed for an admin, or for the circle's owner.
create or replace function public.remove_member(p_circle uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select owner_id into owner from public.circles where id = p_circle;
  if owner is null then raise exception 'Circle not found'; end if;
  if not (public.is_admin() or owner = auth.uid()) then raise exception 'Only the circle owner or an admin can remove people'; end if;
  if p_user = owner then raise exception 'The owner cannot be removed. Delete the circle or transfer it first'; end if;
  if p_user = auth.uid() then raise exception 'Use Leave circle for yourself'; end if;
  delete from public.members where circle_id = p_circle and user_id = p_user;
end $$;
revoke all on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
