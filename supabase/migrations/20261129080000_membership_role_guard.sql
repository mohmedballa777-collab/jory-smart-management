-- Prevent organization admins from granting admin or owner roles directly through PostgREST.
-- Owners may grant admin; no one may change or delete an existing owner membership.
drop policy if exists jory_members_add_admin on public.jory_memberships;
create policy jory_members_add_admin
on public.jory_memberships
for insert
to authenticated
with check (
  private.jory_is_admin(organization_id)
  and role <> 'owner'
  and (role <> 'admin' or private.jory_is_owner(organization_id))
);

drop policy if exists jory_members_update_admin on public.jory_memberships;
create policy jory_members_update_admin
on public.jory_memberships
for update
to authenticated
using (
  private.jory_is_admin(organization_id)
  and role <> 'owner'
)
with check (
  private.jory_is_admin(organization_id)
  and role <> 'owner'
  and (role <> 'admin' or private.jory_is_owner(organization_id))
);
