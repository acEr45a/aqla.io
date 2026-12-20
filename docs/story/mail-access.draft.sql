-- Policy-only review. Keep shared mail separate from per-account drafts and settings.
begin;
alter table public.threads enable row level security;
alter table public.messages enable row level security;
alter table public.draft_history enable row level security;
alter table public.user_inbox_settings enable row level security;

drop policy if exists "Clinicians and Admins can view threads" on public.threads;
drop policy threads_clinician_admin_all on public.threads;
drop policy if exists "Clinicians and Admins can view messages" on public.messages;
drop policy messages_clinician_admin_all on public.messages;
drop policy if exists "Users can manage own drafts" on public.draft_history;
drop policy draft_history_own on public.draft_history;
drop policy if exists "Users can manage own inbox settings" on public.user_inbox_settings;
drop policy user_inbox_settings_own on public.user_inbox_settings;

-- FOR ALL uses USING for WITH CHECK when the latter is omitted.
create policy mail_threads_staff on public.threads for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid())
    and p.role in ('admin','super_admin')));
create policy mail_messages_staff on public.messages for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid())
    and p.role in ('admin','super_admin')));
create policy mail_drafts_owner on public.draft_history for all to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin','super_admin')));
create policy mail_settings_owner on public.user_inbox_settings for all to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin','super_admin')));
commit;
