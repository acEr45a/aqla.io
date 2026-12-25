-- REVIEW DRAFT ONLY. Never applied by this task. Run only in an isolated database.
-- Requires Supabase auth.users, auth.uid(), anon and authenticated roles.
begin;

create table public.story_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('focus', 'learning')),
  label text not null default '' check (char_length(label) <= 80 and label = btrim(label)),
  duration_minutes integer not null check (duration_minutes in (25, 50, 90)),
  status text not null check (status in ('running', 'paused', 'completed', 'discarded')),
  started_at timestamptz not null,
  updated_at timestamptz not null,
  finished_at timestamptz,
  unique (id, user_id),
  check ((status in ('completed', 'discarded')) = (finished_at is not null)),
  check (updated_at >= started_at and (finished_at is null or finished_at >= started_at))
);
create unique index story_one_current_per_owner on public.story_sessions(user_id) where status in ('running', 'paused');
create index story_sessions_owner_finished on public.story_sessions(user_id, finished_at desc) where status = 'completed';

create table public.story_session_segments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  foreign key (session_id, user_id) references public.story_sessions(id, user_id) on delete cascade,
  check (ended_at is null or ended_at >= started_at)
);
create unique index story_one_open_segment on public.story_session_segments(session_id) where ended_at is null;
create index story_segments_owner_session on public.story_session_segments(user_id, session_id);

create table public.story_recovery_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('break', 'daylight', 'movement', 'water', 'screen_free')),
  occurred_at timestamptz not null
);
create index story_recovery_owner_time on public.story_recovery_events(user_id, occurred_at desc);

-- Composite identity prevents request UUID collisions between accounts leaking data.
create table public.story_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  operation text not null,
  payload jsonb not null,
  response jsonb not null,
  created_at timestamptz not null,
  primary key (user_id, request_id)
);

alter table public.story_sessions enable row level security;
alter table public.story_session_segments enable row level security;
alter table public.story_recovery_events enable row level security;
alter table public.story_requests enable row level security;
create policy story_sessions_owner_read on public.story_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy story_segments_owner_read on public.story_session_segments for select to authenticated using (user_id = (select auth.uid()));
create policy story_recovery_owner_read on public.story_recovery_events for select to authenticated using (user_id = (select auth.uid()));
-- Requests are private implementation state: no direct SELECT or write grants.
revoke all on public.story_sessions, public.story_session_segments, public.story_recovery_events, public.story_requests from public, anon, authenticated, service_role;
grant select on public.story_sessions, public.story_session_segments, public.story_recovery_events to authenticated;

create function public.aqla_story(operation text, payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $story$
declare
  actor uuid := auth.uid();
  stamp timestamptz;
  request_uuid uuid;
  target_session uuid;
  prior public.story_requests%rowtype;
  session public.story_sessions%rowtype;
  zone text := coalesce(payload->>'timeZone', 'UTC');
  selected_range text := coalesce(payload->>'range', 'today');
  range_start timestamptz;
  range_end timestamptz;
  active_seconds double precision;
  closed_seconds double precision;
  open_start timestamptz;
  active_session jsonb := null;
  event_rows jsonb;
  response jsonb;
  duration integer;
  session_label text;
begin
  if actor is null then raise exception 'STORY_UNAUTHENTICATED' using errcode = '28000'; end if;
  if payload is null or jsonb_typeof(payload) <> 'object' or operation is null or operation not in ('get','start','pause','resume','finish','discard','recovery') then
    raise exception 'STORY_INVALID_OPERATION' using errcode = '22023';
  end if;
  if (payload ? 'range' and jsonb_typeof(payload->'range') <> 'string')
    or (payload ? 'timeZone' and jsonb_typeof(payload->'timeZone') <> 'string')
    or selected_range not in ('today','7d','30d') or not exists (select 1 from pg_catalog.pg_timezone_names where name = zone) then
    raise exception 'STORY_INVALID_RANGE' using errcode = '22023';
  end if;
  -- Disallow forged ownership, timestamps, activity or arbitrary display regions.
  if exists (select 1 from jsonb_object_keys(payload) as keys(key) where key <> all (
    case operation
      when 'get' then array['range','timeZone']
      when 'start' then array['range','timeZone','requestId','kind','durationMinutes','label']
      when 'recovery' then array['range','timeZone','requestId','kind']
      else array['range','timeZone','requestId','sessionId'] end)) then
    raise exception 'STORY_INVALID_PAYLOAD' using errcode = '22023';
  end if;
  -- Serialize every account transition BEFORE lookup and clock capture. A hash
  -- collision only serializes unrelated users; ownership never depends on hash.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('aqla_story:' || actor::text, 0));
  stamp := clock_timestamp();
  if operation <> 'get' then
    begin
      request_uuid := (payload->>'requestId')::uuid;
    exception when invalid_text_representation then raise exception 'STORY_INVALID_REQUEST' using errcode = '22023'; end;
    if request_uuid is null then raise exception 'STORY_INVALID_REQUEST' using errcode = '22023'; end if;
    select * into prior from public.story_requests r where r.user_id = actor and r.request_id = request_uuid;
    if found then
      if prior.operation <> operation or prior.payload <> payload then raise exception 'STORY_CONFLICT_REQUEST' using errcode = 'P0001'; end if;
      return prior.response;
    end if;
  end if;
  if operation = 'start' then
    if jsonb_typeof(payload->'durationMinutes') <> 'number' or (payload->>'durationMinutes') not in ('25','50','90')
      or coalesce(payload->>'kind','') not in ('focus','learning')
      or (payload ? 'label' and jsonb_typeof(payload->'label') <> 'string') then
      raise exception 'STORY_INVALID_SESSION' using errcode = '22023';
    end if;
    duration := (payload->>'durationMinutes')::integer;
    if duration is null then raise exception 'STORY_INVALID_DURATION' using errcode = '22023'; end if;
    session_label := btrim(coalesce(payload->>'label',''));
    if char_length(session_label) > 80 then raise exception 'STORY_INVALID_LABEL' using errcode = '22023'; end if;
    if exists (select 1 from public.story_sessions s where s.user_id = actor and s.status in ('running','paused')) then
      raise exception 'STORY_CONFLICT_ACTIVE' using errcode = 'P0001';
    end if;
    insert into public.story_sessions(user_id,kind,label,duration_minutes,status,started_at,updated_at)
      values(actor,payload->>'kind',session_label,duration,'running',stamp,stamp) returning id into target_session;
    insert into public.story_session_segments(session_id,user_id,started_at) values(target_session,actor,stamp);
  elsif operation = 'recovery' then
    if coalesce(payload->>'kind','') not in ('break','daylight','movement','water','screen_free') then
      raise exception 'STORY_INVALID_RECOVERY' using errcode = '22023';
    end if;
    insert into public.story_recovery_events(user_id,kind,occurred_at) values(actor,payload->>'kind',stamp);
  elsif operation in ('pause','resume','finish','discard') then
    begin target_session := (payload->>'sessionId')::uuid;
    exception when invalid_text_representation then raise exception 'STORY_INVALID_SESSION' using errcode = '22023'; end;
    select * into session from public.story_sessions s where s.id = target_session and s.user_id = actor for update;
    if not found then raise exception 'STORY_CONFLICT_SESSION' using errcode = 'P0001'; end if;
    -- A distinct repeated finish is harmless and never generates a second event.
    if operation = 'finish' and session.status = 'completed' then null;
    else
      if session.status not in ('running','paused') or (operation = 'pause' and session.status <> 'running') or (operation = 'resume' and session.status <> 'paused') then
        raise exception 'STORY_CONFLICT_TRANSITION' using errcode = 'P0001';
      end if;
      select coalesce(sum(greatest(0,extract(epoch from (coalesce(g.ended_at,stamp) - g.started_at)))),0)
        into active_seconds from public.story_session_segments g where g.session_id = target_session and g.user_id = actor;
      if operation = 'resume' and active_seconds >= session.duration_minutes * 60 then
        raise exception 'STORY_CONFLICT_DEADLINE' using errcode = 'P0001';
      end if;
      if operation in ('pause','finish','discard') then
        update public.story_session_segments g set ended_at = greatest(g.started_at, stamp)
          where g.session_id = target_session and g.user_id = actor and g.ended_at is null;
      elsif operation = 'resume' then
        insert into public.story_session_segments(session_id,user_id,started_at) values(target_session,actor,stamp);
      end if;
      update public.story_sessions s set status = case operation when 'pause' then 'paused' when 'resume' then 'running' when 'finish' then 'completed' else 'discarded' end,
        updated_at = greatest(s.started_at, stamp), finished_at = case when operation in ('finish','discard') then greatest(s.started_at,stamp) else null end
        where s.id = target_session and s.user_id = actor;
    end if;
  end if;

  range_start := (((stamp at time zone zone)::date - case selected_range when '7d' then 6 when '30d' then 29 else 0 end)::timestamp at time zone zone);
  range_end := ((((stamp at time zone zone)::date + 1)::timestamp) at time zone zone);
  select * into session from public.story_sessions s where s.user_id = actor and s.status in ('running','paused');
  if found then
    select coalesce(sum(case when g.ended_at is not null then greatest(0,extract(epoch from (g.ended_at-g.started_at))) else 0 end),0),
      max(g.started_at) filter (where g.ended_at is null)
      into closed_seconds, open_start from public.story_session_segments g where g.session_id = session.id and g.user_id = actor;
    active_seconds := least(session.duration_minutes*60, closed_seconds + case when open_start is null then 0 else greatest(0,extract(epoch from (stamp-open_start))) end);
    active_session := jsonb_build_object('id',session.id,'kind',session.kind,'label',session.label,'durationMinutes',session.duration_minutes,
      'status',case when active_seconds >= session.duration_minutes*60 then 'ready_to_finish' else session.status end,
      'startedAt',session.started_at,'updatedAt',session.updated_at,'finishedAt',session.finished_at,
      'activeSeconds',active_seconds,'remainingSeconds',greatest(0,session.duration_minutes*60-active_seconds),
      'deadlineAt',case when session.status = 'running' and open_start is not null then open_start + make_interval(secs => greatest(0,session.duration_minutes*60-closed_seconds)) else null end);
  end if;
  select coalesce(jsonb_agg(e.event order by e.occurred_at desc, e.id), '[]'::jsonb) into event_rows from (
    select s.id::text as id,s.finished_at as occurred_at,jsonb_build_object('id',s.id,'kind',s.kind || '_completed','occurredAt',s.finished_at,
      'regionKey',case s.kind when 'focus' then 'focus' else 'learning_capacity' end,'label',case when s.label <> '' then s.label else initcap(s.kind) || ' session completed' end,
      'activeSeconds',least(s.duration_minutes*60,(select coalesce(sum(greatest(0,extract(epoch from (g.ended_at-g.started_at)))),0) from public.story_session_segments g where g.session_id=s.id and g.user_id=actor)),
      'recoveryKind',null,'source','web_session','provenance',jsonb_build_object('sessionId',s.id,'durationMinutes',s.duration_minutes)) as event
    from public.story_sessions s where s.user_id=actor and s.status='completed' and s.finished_at >= range_start and s.finished_at < range_end
    union all
    select r.id::text,r.occurred_at,jsonb_build_object('id',r.id,'kind','recovery_logged','occurredAt',r.occurred_at,'regionKey','sleep_recovery',
      'label',replace(initcap(r.kind),'_',' ') || ' logged','activeSeconds',null,'recoveryKind',r.kind,'source','self_report','provenance',jsonb_build_object('recoveryKind',r.kind))
    from public.story_recovery_events r where r.user_id=actor and r.occurred_at >= range_start and r.occurred_at < range_end
  ) e;
  response := jsonb_build_object('serverNow',stamp,'range',selected_range,'activeSession',active_session,'events',event_rows,'status','ready','storyMessage',null);
  if operation <> 'get' then
    insert into public.story_requests(user_id,request_id,operation,payload,response,created_at) values(actor,request_uuid,operation,payload,response,stamp);
  end if;
  return response;
end;
$story$;
revoke all on function public.aqla_story(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.aqla_story(text,jsonb) to authenticated;
comment on function public.aqla_story(text,jsonb) is 'Private actor-owned story transitions; no health inference or Pulse publication. Review-only draft until separately approved.';
commit;
