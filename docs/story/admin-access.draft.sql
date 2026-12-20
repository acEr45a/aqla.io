-- Local review draft only. Reconcile deployed grants, policies, profile defaults,
-- triggers and role helper before any migration. No existing profile data changed.
begin;

alter table public.admin_otps enable row level security;
revoke all on public.admin_otps from public, anon, authenticated;
grant select, insert, update on public.admin_otps to service_role;
-- Existing permissive policies cannot reopen browser access after a later grant.
create policy admin_otps_no_browser on public.admin_otps
  as restrictive for all to anon, authenticated using (false) with check (false);

alter table public.profiles enable row level security;
-- Restrictive policies only narrow existing registration/administration policies.
-- Browser registration may supply an empty device list, never a trusted device.
create policy profiles_safe_initial_state on public.profiles
  as restrictive for insert to anon, authenticated with check (
    (select auth.uid()) is not null
    and (
      (id = (select auth.uid()) and role = 'user')
      or (id <> (select auth.uid()) and (select public.is_admin()))
    )
    and (admin_trusted_devices is null or to_jsonb(admin_trusted_devices) = '[]'::jsonb)
    and admin_otp_failed_attempts = 0
    and admin_otp_locked_until is null
  );

-- A table-wide UPDATE grant overrides column revocations. Inspect final values
-- after all BEFORE triggers (including the legacy trusted-device protection).
create function public.guard_profile_admin_state() returns trigger
language plpgsql security invoker set search_path = pg_catalog
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.id is distinct from old.id
      or to_jsonb(new.admin_trusted_devices) is distinct from to_jsonb(old.admin_trusted_devices)
      or new.admin_otp_failed_attempts is distinct from old.admin_otp_failed_attempts
      or new.admin_otp_locked_until is distinct from old.admin_otp_locked_until then
      raise exception 'Profile verification state is managed by the server' using errcode = '42501';
    end if;
    -- An AFTER trigger can already see the new role. For a self-update,
    -- consult the prior value instead of looking up the newly written row.
    if new.role is distinct from old.role and not coalesce(
      case when old.id = auth.uid() then old.role in ('admin', 'super_admin')
        else public.is_admin() end, false) then
      raise exception 'Role change not permitted' using errcode = '42501';
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function public.guard_profile_admin_state() from public, anon, authenticated;
create trigger guard_profile_admin_state after update on public.profiles
  for each row execute function public.guard_profile_admin_state();
commit;
