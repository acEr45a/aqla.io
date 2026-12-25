-- Isolated test database ONLY, after schema.draft.sql. Fixture changes roll back.
-- Run as database owner with SET ROLE ability; never against the configured app DB.
begin;
insert into auth.users(id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
create function pg_temp.assert_story(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Assertion failed: %',label; end if; end $$;
create function pg_temp.expect_story_error(statement text, expected_code text) returns void language plpgsql as $$
declare caught boolean := false;
begin
  begin execute statement;
  exception when others then
    if sqlstate <> expected_code then raise exception 'Expected %, got %: %',expected_code,sqlstate,sqlerrm; end if;
    caught := true;
  end;
  if not caught then raise exception 'Expected denial: %',statement; end if;
end $$;

set local role anon;
select pg_temp.expect_story_error($q$select public.aqla_story('get','{}')$q$,'42501');
select pg_temp.expect_story_error($q$select * from public.story_sessions$q$,'42501');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.expect_story_error($q$select public.aqla_story('get','{}')$q$,'28000');
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select pg_temp.assert_story((public.aqla_story('get','{"range":"today","timeZone":"Asia/Muscat"}')->'activeSession')='null'::jsonb,'initial empty snapshot');
select pg_temp.expect_story_error($q$select public.aqla_story('get','{"user_id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}')$q$,'22023');
select pg_temp.expect_story_error($q$select public.aqla_story('get','{"range":"all"}')$q$,'22023');
select pg_temp.expect_story_error($q$select public.aqla_story('get','{"range":null}')$q$,'22023');
select pg_temp.expect_story_error($q$select public.aqla_story('get','{"timeZone":null}')$q$,'22023');
select pg_temp.expect_story_error($q$select public.aqla_story('get','{"timeZone":"Mars/Space"}')$q$,'22023');
select pg_temp.expect_story_error($q$select public.aqla_story('start','{"requestId":"11111111-1111-4111-8111-111111111111","kind":"focus","durationMinutes":1}')$q$,'22023');
select pg_temp.expect_story_error($q$select public.aqla_story('recovery','{"requestId":"11111111-1111-4111-8111-111111111111","kind":"location"}')$q$,'22023');
select pg_temp.expect_story_error($q$insert into public.story_sessions(user_id,kind,duration_minutes,status,started_at,updated_at) values(auth.uid(),'focus',25,'running',now(),now())$q$,'42501');
select pg_temp.expect_story_error($q$update public.story_sessions set status='completed'$q$,'42501');
select pg_temp.expect_story_error($q$delete from public.story_sessions$q$,'42501');
select pg_temp.expect_story_error($q$insert into public.story_recovery_events(user_id,kind,occurred_at) values(auth.uid(),'water',now())$q$,'42501');
select pg_temp.expect_story_error($q$insert into public.story_session_segments(session_id,user_id,started_at) values(gen_random_uuid(),auth.uid(),now())$q$,'42501');
select pg_temp.expect_story_error($q$select * from public.story_requests$q$,'42501');
select pg_temp.expect_story_error($q$insert into public.story_requests(user_id,request_id,operation,payload,response,created_at) values(auth.uid(),gen_random_uuid(),'start','{}','{}',now())$q$,'42501');

select set_config('story.test_first_response', public.aqla_story('start','{"requestId":"11111111-1111-4111-8111-111111111111","kind":"focus","durationMinutes":25,"label":"  Write chapter  "}')::text,true);
select set_config('story.test_session',(current_setting('story.test_first_response')::jsonb#>>'{activeSession,id}'),true);
select pg_temp.assert_story((current_setting('story.test_first_response')::jsonb#>>'{activeSession,label}')='Write chapter','label normalized');
select pg_temp.assert_story(public.aqla_story('start','{"requestId":"11111111-1111-4111-8111-111111111111","kind":"focus","durationMinutes":25,"label":"  Write chapter  "}')=current_setting('story.test_first_response')::jsonb,'identical request exact original response');
select pg_temp.expect_story_error($q$select public.aqla_story('start','{"requestId":"11111111-1111-4111-8111-111111111111","kind":"learning","durationMinutes":25}')$q$,'P0001');
select pg_temp.expect_story_error($q$select public.aqla_story('start','{"requestId":"22222222-2222-4222-8222-222222222222","kind":"focus","durationMinutes":50}')$q$,'P0001');
select pg_temp.expect_story_error($q$select public.aqla_story('resume',jsonb_build_object('requestId','22222222-2222-4222-8222-222222222222','sessionId',current_setting('story.test_session')))$q$,'P0001');

-- Owner B sees none of A's rows and cannot transition A. Same request UUID is
-- legal in B's namespace and must not return A's cached response.
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select pg_temp.assert_story((select count(*)=0 from public.story_sessions),'B cannot SELECT A session');
select pg_temp.assert_story((select count(*)=0 from public.story_session_segments),'B cannot SELECT A segments');
select pg_temp.expect_story_error($q$select public.aqla_story('finish',jsonb_build_object('requestId','22222222-2222-4222-8222-222222222222','sessionId',current_setting('story.test_session')))$q$,'P0001');
select pg_temp.assert_story(jsonb_array_length(public.aqla_story('recovery','{"requestId":"11111111-1111-4111-8111-111111111111","kind":"water"}')->'events')=1,'B request namespace independent');
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select pg_temp.assert_story((select count(*)=0 from public.story_recovery_events),'A cannot SELECT B recovery');

-- Real persisted timestamps arranged by owner fixture, not a client clock mock.
reset role;
update public.story_sessions set started_at=clock_timestamp()-interval '10 minutes' where id=current_setting('story.test_session')::uuid;
update public.story_session_segments set started_at=clock_timestamp()-interval '2 minutes' where session_id=current_setting('story.test_session')::uuid;
set local role authenticated;
select public.aqla_story('pause',jsonb_build_object('requestId','22222222-2222-4222-8222-222222222222','sessionId',current_setting('story.test_session')));
select pg_temp.assert_story((public.aqla_story('get','{}')#>>'{activeSession,status}')='paused','pause persisted');
select pg_temp.assert_story((public.aqla_story('get','{}')#>'{activeSession,deadlineAt}')='null'::jsonb,'paused has no deadline');
select pg_temp.expect_story_error($q$select public.aqla_story('pause',jsonb_build_object('requestId','33333333-3333-4333-8333-333333333333','sessionId',current_setting('story.test_session')))$q$,'P0001');
select pg_temp.expect_story_error($q$select public.aqla_story('start','{"requestId":"33333333-3333-4333-8333-333333333333","kind":"focus","durationMinutes":25}')$q$,'P0001');
reset role;
-- A long pause gap does not contribute to active seconds.
update public.story_session_segments set started_at=clock_timestamp()-interval '10 minutes',ended_at=clock_timestamp()-interval '8 minutes' where session_id=current_setting('story.test_session')::uuid;
set local role authenticated;
select pg_temp.assert_story(abs((public.aqla_story('get','{}')#>>'{activeSession,activeSeconds}')::numeric-120)<1,'pause gap excluded');
select public.aqla_story('resume',jsonb_build_object('requestId','33333333-3333-4333-8333-333333333333','sessionId',current_setting('story.test_session')));
reset role;
update public.story_session_segments set started_at=clock_timestamp()-interval '1 minute' where session_id=current_setting('story.test_session')::uuid and ended_at is null;
set local role authenticated;
select public.aqla_story('finish',jsonb_build_object('requestId','44444444-4444-4444-8444-444444444444','sessionId',current_setting('story.test_session')));
select pg_temp.assert_story(jsonb_array_length(public.aqla_story('get','{}')->'events')=1,'finish one event');
select pg_temp.assert_story(abs((public.aqla_story('get','{}')#>>'{events,0,activeSeconds}')::numeric-180)<1,'active segments sum without pause');
select public.aqla_story('finish',jsonb_build_object('requestId','55555555-5555-4555-8555-555555555555','sessionId',current_setting('story.test_session')));
select pg_temp.assert_story(jsonb_array_length(public.aqla_story('get','{}')->'events')=1,'distinct repeated finish no duplicate');
select pg_temp.assert_story(public.aqla_story('start','{"requestId":"11111111-1111-4111-8111-111111111111","kind":"focus","durationMinutes":25,"label":"  Write chapter  "}')=current_setting('story.test_first_response')::jsonb,'old request still returns original cached result');
select pg_temp.assert_story((public.aqla_story('get','{}')->'activeSession')='null'::jsonb,'replaying old start did not create another session');
select pg_temp.expect_story_error($q$select public.aqla_story('discard',jsonb_build_object('requestId','66666666-6666-4666-8666-666666666666','sessionId',current_setting('story.test_session')))$q$,'P0001');

-- Read beyond deadline remains active; no completion before explicit finish.
select set_config('story.test_deadline',(public.aqla_story('start','{"requestId":"66666666-6666-4666-8666-666666666666","kind":"learning","durationMinutes":25}')#>>'{activeSession,id}'),true);
reset role;
update public.story_sessions set started_at=clock_timestamp()-interval '2 days' where id=current_setting('story.test_deadline')::uuid;
update public.story_session_segments set started_at=clock_timestamp()-interval '2 days' where session_id=current_setting('story.test_deadline')::uuid;
set local role authenticated;
select pg_temp.assert_story((public.aqla_story('get','{"range":"7d"}')#>>'{activeSession,status}')='ready_to_finish','deadline derived, active across ranges');
select pg_temp.assert_story((public.aqla_story('get','{}')#>>'{activeSession,activeSeconds}')::numeric=1500,'duration capped');
select pg_temp.assert_story(jsonb_array_length(public.aqla_story('get','{}')->'events')=1,'deadline did not create completion');
select pg_temp.expect_story_error($q$select public.aqla_story('start','{"requestId":"77777777-7777-4777-8777-777777777777","kind":"focus","durationMinutes":25}')$q$,'P0001');
select public.aqla_story('pause',jsonb_build_object('requestId','10101010-1010-4010-8010-101010101010','sessionId',current_setting('story.test_deadline')));
select pg_temp.expect_story_error($q$select public.aqla_story('resume',jsonb_build_object('requestId','12121212-1212-4212-8212-121212121212','sessionId',current_setting('story.test_deadline')))$q$,'P0001');
select public.aqla_story('finish',jsonb_build_object('requestId','77777777-7777-4777-8777-777777777777','sessionId',current_setting('story.test_deadline')));
select pg_temp.assert_story((public.aqla_story('get','{}')#>>'{events,0,activeSeconds}')::numeric=1500,'finished duration capped');
select set_config('story.test_discard',(public.aqla_story('start','{"requestId":"88888888-8888-4888-8888-888888888888","kind":"focus","durationMinutes":25}')#>>'{activeSession,id}'),true);
select public.aqla_story('discard',jsonb_build_object('requestId','99999999-9999-4999-8999-999999999999','sessionId',current_setting('story.test_discard')));
select pg_temp.assert_story(jsonb_array_length(public.aqla_story('get','{}')->'events')=2,'discard excluded');
select pg_temp.assert_story((public.aqla_story('get','{}')->'activeSession')='null'::jsonb,'discard clears active');
select pg_temp.assert_story((select count(*)=0 from public.story_session_segments where ended_at is null),'no orphan open segments');

-- RLS also rejects table-level cross-owner visibility after all transitions.
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select pg_temp.assert_story((select count(*)=0 from public.story_sessions),'B cannot read completed A rows');
select pg_temp.assert_story((select count(*)=0 from public.story_session_segments),'B cannot read closed A segments');
reset role;
select pg_temp.assert_story((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='public.aqla_story(text,jsonb)'::regprocedure),'definer search path pinned');
select pg_temp.assert_story(not has_table_privilege('authenticated','public.story_requests','select'),'request cache inaccessible');
select pg_temp.assert_story(not has_function_privilege('service_role','public.aqla_story(text,jsonb)','execute'),'only authenticated RPC grant');
-- Unique index separately enforces one current even if an owner bypasses RPC.
insert into public.story_sessions(user_id,kind,duration_minutes,status,started_at,updated_at) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','focus',25,'paused',now(),now());
select pg_temp.expect_story_error($q$insert into public.story_sessions(user_id,kind,duration_minutes,status,started_at,updated_at) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','focus',25,'running',now(),now())$q$,'23505');

-- Open segment uniqueness remains enforced independently of RPC correctness.
select set_config('story.test_unique',(select id::text from public.story_sessions where status='paused' and user_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),true);
insert into public.story_session_segments(session_id,user_id,started_at) values(current_setting('story.test_unique')::uuid,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now());
select pg_temp.expect_story_error($q$insert into public.story_session_segments(session_id,user_id,started_at) values(current_setting('story.test_unique')::uuid,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now())$q$,'23505');

-- Calendar ranges use the supplied IANA zone; endpoints are half-open.
insert into public.story_recovery_events(user_id,kind,occurred_at) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','daylight',((clock_timestamp() at time zone 'Asia/Muscat')::date::timestamp at time zone 'Asia/Muscat')),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','movement',((clock_timestamp() at time zone 'Asia/Muscat')::date::timestamp at time zone 'Asia/Muscat')-interval '1 millisecond'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','screen_free',(((clock_timestamp() at time zone 'Asia/Muscat')::date+1)::timestamp at time zone 'Asia/Muscat'));
set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select pg_temp.assert_story((select count(*)=1 from jsonb_array_elements(public.aqla_story('get','{"range":"today","timeZone":"Asia/Muscat"}')->'events') e where e->>'kind'='recovery_logged'),'local today endpoint filtering');
select pg_temp.assert_story((select count(*)=2 from jsonb_array_elements(public.aqla_story('get','{"range":"7d","timeZone":"Asia/Muscat"}')->'events') e where e->>'kind'='recovery_logged'),'seven calendar dates include yesterday');
-- A future segment cannot create negative active seconds.
reset role;
update public.story_session_segments set started_at=clock_timestamp()+interval '1 hour' where session_id=current_setting('story.test_unique')::uuid;
update public.story_sessions set status='running' where id=current_setting('story.test_unique')::uuid;
set local role authenticated;
select pg_temp.assert_story((public.aqla_story('get','{}')#>>'{activeSession,activeSeconds}')::numeric=0,'future timestamp clamped');
rollback;
