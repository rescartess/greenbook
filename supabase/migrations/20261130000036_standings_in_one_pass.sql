-- 0036 Leaderboard numbers in one pass (owner request 30 Nov 2026, from the audit).
--
-- private.subject_standings (behind the dashboard banner, the leaderboard and student profiles) asked
-- four separate questions per student, and one more per attempt for the time. That is fine for 139
-- students and grows with every new one. It now reads the subject's attempts and answers once and adds
-- them up per student. Same columns, same numbers: checked on the live data before applying (276 rows
-- for English and Math, no difference).

create or replace function private.subject_standings(p_subject text)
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
    where a.subject = p_subject and a.status in ('in_progress', 'completed')
    group by a.user_id
  ),
  last_answer as (
    select am.attempt_id, max(r.updated_at) as at
    from public.attempts a
    join public.attempt_modules am on am.attempt_id = a.id
    join public.responses r on r.attempt_module_id = am.id
    where a.subject = p_subject and a.status in ('in_progress', 'completed')
    group by am.attempt_id
  ),
  times as (
    -- Per attempt like private.attempt_seconds: start to finish (or to the last answer), 4 hours at most.
    select a.user_id,
      sum(coalesce(least(14400, greatest(0, extract(epoch from (coalesce(a.finished_at, la.at) - a.started_at))))::integer, 0)) as seconds,
      max(a.scaled_score) filter (where a.mode = 'timed' and a.status = 'completed') as best_score
    from public.attempts a
    left join last_answer la on la.attempt_id = a.id
    where a.subject = p_subject and a.status in ('in_progress', 'completed')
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
  where p.role = 'student' or p.id = (select auth.uid());
$$;
