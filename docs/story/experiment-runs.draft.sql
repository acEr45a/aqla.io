-- Review draft for an isolated database. No live migration.
begin;

create table public.experiment_runs (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  kind text not null check (kind in ('arrow', 'digit')),
  protocol integer not null check (protocol = 1),
  input_method text not null check (input_method in ('keyboard', 'pointer', 'mixed', 'unknown')),
  completed_at timestamptz not null check (isfinite(completed_at)),
  summary jsonb not null check (jsonb_typeof(summary) = 'object'),
  primary key (user_id, id),
  -- IS TRUE rejects missing keys, which otherwise produce SQL NULL.
  constraint experiment_summary_v1 check ((case kind
    when 'digit' then
      summary - array['hits','misses','falseAlarms','correctRejections'] = '{}'::jsonb
      and jsonb_typeof(summary->'hits') = 'number' and summary->>'hits' ~ '^[0-9]{1,2}$'
      and jsonb_typeof(summary->'misses') = 'number' and summary->>'misses' ~ '^[0-9]{1,2}$'
      and jsonb_typeof(summary->'falseAlarms') = 'number' and summary->>'falseAlarms' ~ '^[0-9]{1,2}$'
      and jsonb_typeof(summary->'correctRejections') = 'number' and summary->>'correctRejections' ~ '^[0-9]{1,2}$'
      and (summary->>'hits')::numeric + (summary->>'misses')::numeric = 32
      and (summary->>'falseAlarms')::numeric + (summary->>'correctRejections')::numeric = 4
    when 'arrow' then
      summary - array['matching','conflicting'] = '{}'::jsonb
      and jsonb_typeof((summary->'matching')) = 'object'
      and (summary->'matching') - array['correct','wrong','unanswered','median'] = '{}'::jsonb
      and jsonb_typeof((summary->'matching')->'correct') = 'number' and (summary->'matching')->>'correct' ~ '^[0-9]{1,2}$'
      and jsonb_typeof((summary->'matching')->'wrong') = 'number' and (summary->'matching')->>'wrong' ~ '^[0-9]{1,2}$'
      and jsonb_typeof((summary->'matching')->'unanswered') = 'number' and (summary->'matching')->>'unanswered' ~ '^[0-9]{1,2}$'
      and ((summary->'matching')->>'correct')::numeric + ((summary->'matching')->>'wrong')::numeric
        + ((summary->'matching')->>'unanswered')::numeric = 12
      and case when (summary->'matching')->>'correct' = '0' then (summary->'matching')->'median' = 'null'::jsonb
        else jsonb_typeof((summary->'matching')->'median') = 'number'
          and ((summary->'matching')->>'median')::numeric >= 0
          and ((summary->'matching')->>'median')::numeric < 1200 end
      and jsonb_typeof((summary->'conflicting')) = 'object'
      and (summary->'conflicting') - array['correct','wrong','unanswered','median'] = '{}'::jsonb
      and jsonb_typeof((summary->'conflicting')->'correct') = 'number' and (summary->'conflicting')->>'correct' ~ '^[0-9]{1,2}$'
      and jsonb_typeof((summary->'conflicting')->'wrong') = 'number' and (summary->'conflicting')->>'wrong' ~ '^[0-9]{1,2}$'
      and jsonb_typeof((summary->'conflicting')->'unanswered') = 'number' and (summary->'conflicting')->>'unanswered' ~ '^[0-9]{1,2}$'
      and ((summary->'conflicting')->>'correct')::numeric + ((summary->'conflicting')->>'wrong')::numeric
        + ((summary->'conflicting')->>'unanswered')::numeric = 12
      and case when (summary->'conflicting')->>'correct' = '0' then (summary->'conflicting')->'median' = 'null'::jsonb
        else jsonb_typeof((summary->'conflicting')->'median') = 'number'
          and ((summary->'conflicting')->>'median')::numeric >= 0
          and ((summary->'conflicting')->>'median')::numeric < 1200 end
  end) is true)
);

create index experiment_runs_history on public.experiment_runs (user_id, completed_at desc, id);
alter table public.experiment_runs enable row level security;
revoke all on public.experiment_runs from public, anon, authenticated, service_role;
grant select, insert, delete on public.experiment_runs to authenticated;
create policy experiment_read on public.experiment_runs for select to authenticated
  using (user_id = (select auth.uid()));
create policy experiment_save on public.experiment_runs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy experiment_delete on public.experiment_runs for delete to authenticated
  using (user_id = (select auth.uid()));
commit;
