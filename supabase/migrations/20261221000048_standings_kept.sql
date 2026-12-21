-- 0048 The rankings are kept in a table (owner request 21 Dec 2026: "publish all 7 changes", after the
-- list of what still makes pages slow).
--
-- The leaderboard, the dashboard banner and a student's profile all asked private.subject_standings, which
-- added up every student's answers in the subject on every visit: about 0.37 s for the leaderboard and
-- 0.35 s for the banner on average on the live site, on every dashboard visit, and growing with every
-- student. Now the counting is done once a minute by a job (pg_cron) and kept in private.standings; the
-- three functions read that table in a few milliseconds.
--
-- What a student sees:
--  * Their own numbers are still counted on the spot (one student's work is quick), so the banner and their
--    own row on the leaderboard are never behind.
--  * Other students' numbers can be up to a minute old.
--  * If the job ever stops (table older than 5 minutes, or never filled), everything is counted on the spot
--    again, as before: slower, never wrong or frozen.
--
-- Same columns and same numbers as 0043: checked in tests/db/standings-kept.test.ts and on the live data.

-- The counting itself, as in 0043. With p_user it counts that one person only.
create function private.count_standings(p_subject text, p_user uuid default null)
returns table (id uuid, correct integer, seconds integer, answered integer, best_score integer)
language sql
stable
security definer
set search_path = ''
as $$
  with answers as (
    select a.user_id,
      count(distinct r.question_id) filter (where r.is_correct) as correct,
      count(*) filter (where r.answer is not null) as answered
    from public.attempts a
    join public.attempt_modules am on am.attempt_id = a.id
    join public.responses r on r.attempt_module_id = am.id
    where a.subject = p_subject and a.status in ('in_progress', 'completed') and (p_user is null or a.user_id = p_user)
    group by a.user_id
  ),
  last_answer as (
    select am.attempt_id, max(r.updated_at) as at
    from public.attempts a
    join public.attempt_modules am on am.attempt_id = a.id
    join public.responses r on r.attempt_module_id = am.id
    where a.subject = p_subject and a.status in ('in_progress', 'completed') and (p_user is null or a.user_id = p_user)
    group by am.attempt_id
  ),
  times as (
    -- Per attempt like private.attempt_seconds: start to finish (or to the last answer), 4 hours at most.
    select a.user_id,
      sum(coalesce(least(14400, greatest(0, extract(epoch from (coalesce(a.finished_at, la.at) - a.started_at))))::integer, 0)) as seconds,
      max(a.scaled_score) filter (where a.mode = 'timed' and a.status = 'completed') as best_score
    from public.attempts a
    left join last_answer la on la.attempt_id = a.id
    where a.subject = p_subject and a.status in ('in_progress', 'completed') and (p_user is null or a.user_id = p_user)
    group by a.user_id
  )
  select p.id,
    coalesce(an.correct, 0)::integer,
    coalesce(t.seconds, 0)::integer,
    coalesce(an.answered, 0)::integer,
    t.best_score
  from public.profiles p
  left join answers an on an.user_id = p.id
  left join times t on t.user_id = p.id
  where p_user is null or p.id = p_user;
$$;

create table private.standings (
  subject text not null check (subject in ('english', 'math')),
  user_id uuid not null references public.profiles (id) on delete cascade,
  correct integer not null,
  seconds integer not null,
  answered integer not null,
  best_score integer,
  primary key (subject, user_id)
);
alter table private.standings enable row level security;

-- When each subject was last counted.
create table private.standings_refreshed (
  subject text primary key check (subject in ('english', 'math')),
  at timestamptz not null
);
alter table private.standings_refreshed enable row level security;

-- Counts both subjects again. Only rows whose numbers changed are written, so a quiet minute writes nothing
-- but the two times.
create function private.refresh_standings()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s text;
  started timestamptz;
begin
  foreach s in array array['english', 'math'] loop
    started := clock_timestamp();
    insert into private.standings as st (subject, user_id, correct, seconds, answered, best_score)
      select s, c.id, c.correct, c.seconds, c.answered, c.best_score from private.count_standings(s) c
    on conflict (subject, user_id) do update
      set correct = excluded.correct, seconds = excluded.seconds, answered = excluded.answered, best_score = excluded.best_score
      where (st.correct, st.seconds, st.answered, st.best_score) is distinct from (excluded.correct, excluded.seconds, excluded.answered, excluded.best_score);
    insert into private.standings_refreshed as f (subject, at) values (s, started)
    on conflict (subject) do update set at = excluded.at;
  end loop;
  -- The job writes a line to its own log every minute; keep one day of it. Tidying the log must never undo
  -- the counting above, so a failure here is let go.
  begin
    if to_regclass('cron.job_run_details') is not null then
      execute $q$delete from cron.job_run_details where end_time < now() - interval '1 day'$q$;
    end if;
  exception when others then
    null;
  end;
end;
$$;

create function private.standings_fresh(p_subject text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select f.at > now() - interval '5 minutes' from private.standings_refreshed f where f.subject = p_subject), false);
$$;

-- What the leaderboard, the banner and profiles read. Same columns as before.
create or replace function private.subject_standings(p_subject text)
returns table (id uuid, correct integer, seconds integer, answered integer, best_score integer)
language sql
stable
security definer
set search_path = ''
as $$
  -- Everyone but the caller: from the table.
  select st.user_id, st.correct, st.seconds, st.answered, st.best_score
  from private.standings st
  where (select private.standings_fresh(p_subject))
    and st.subject = p_subject
    and st.user_id is distinct from (select auth.uid())
  union all
  -- The caller: counted now, so their own numbers are never behind.
  select c.id, c.correct, c.seconds, c.answered, c.best_score
  from private.count_standings(p_subject, (select auth.uid())) c
  where (select private.standings_fresh(p_subject)) and (select auth.uid()) is not null
  union all
  -- The table is old or empty (the job has stopped): count everyone now, as before 0048.
  select c.id, c.correct, c.seconds, c.answered, c.best_score
  from private.count_standings(p_subject) c
  where not (select private.standings_fresh(p_subject));
$$;

revoke all on function private.count_standings(text, uuid) from public, anon, authenticated;
revoke all on function private.refresh_standings() from public, anon, authenticated;
revoke all on function private.standings_fresh(text) from public, anon, authenticated;

-- The leaderboard as in 0044; the rank is found in one pass instead of one count per student (the same
-- number: 1 + how many have more correct answers).
create or replace function public.list_leaderboard(p_subject text, p_limit integer default 50)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with t as (
    select * from private.subject_standings(p_subject) s
    where s.answered > 0 or s.id = (select auth.uid())
  ),
  ranked as (
    select t.*, rank() over (order by t.correct desc) as rank,
      row_number() over (order by t.correct desc, t.seconds desc, t.id) as pos
    from t
  )
  select jsonb_build_object(
    'students', (select count(*) from t),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'rank', r.rank,
        'name', coalesce(nullif(btrim(p.display_name), ''), 'Student'),
        'avatar', p.avatar_path,
        'correct', r.correct,
        'seconds', r.seconds,
        'answered', r.answered,
        'bestScore', r.best_score,
        'me', r.id = (select auth.uid()),
        'owner', p.role = 'admin'
      ) || private.worn_items(r.id) order by r.pos)
      from ranked r join public.profiles p on p.id = r.id
      where r.pos <= least(greatest(p_limit, 1), 200) or r.id = (select auth.uid()) or p.role = 'admin'
    ), '[]'::jsonb)
  );
$$;

-- Fill the table now, and count again every minute where the database has pg_cron (Supabase does; the
-- test database doesn't, and there the tests call private.refresh_standings() themselves).
select private.refresh_standings();

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.unschedule(jobid) from cron.job where jobname = 'qt-refresh-standings';
    perform cron.schedule('qt-refresh-standings', '* * * * *', 'select private.refresh_standings()');
  end if;
end;
$$;
