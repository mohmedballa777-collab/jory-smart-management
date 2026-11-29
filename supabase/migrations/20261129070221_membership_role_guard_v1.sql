-- Enforce role assignment and management boundaries at the database layer.
-- Owners can manage all non-owner memberships; admins can manage ordinary members only.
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
  and (private.jory_is_owner(organization_id) or role <> 'admin')
)
with check (
  private.jory_is_admin(organization_id)
  and role <> 'owner'
  and (role <> 'admin' or private.jory_is_owner(organization_id))
);

drop policy if exists jory_members_delete_admin on public.jory_memberships;
create policy jory_members_delete_admin
on public.jory_memberships
for delete
to authenticated
using (
  private.jory_is_admin(organization_id)
  and role <> 'owner'
  and (private.jory_is_owner(organization_id) or role <> 'admin')
);
