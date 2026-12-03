-- 0040 Two counts for a student's own pages, as database functions (4 Dec 2026).
--
-- The side menu's Mistakes badge and the dashboard's "accuracy by area" used to join the
-- questions table from the website. They now ask the database for the finished numbers,
-- so student pages never read the questions table themselves (see 0041).

-- How many questions wait in Mistakes, per subject: {"english": 12, "math": 3}.
create function public.get_my_mistake_counts()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'english', count(*) filter (where q.subject = 'english'),
    'math', count(*) filter (where q.subject = 'math')
  )
  from public.question_progress p
  join public.questions q on q.id = p.question_id and q.status <> 'retired'
  where p.user_id = (select auth.uid()) and p.times_wrong > 0 and not p.mastered;
$$;

-- Checked answers per SAT area in one subject: [{"area": "Algebra", "right": 31, "total": 40}, ...].
create function public.get_my_area_accuracy(p_subject text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('area', x.area, 'right', x.right_count, 'total', x.total)), '[]'::jsonb)
  from (
    select d.name as area, count(*) filter (where r.is_correct) as right_count, count(*) as total
    from public.attempts a
    join public.attempt_modules am on am.attempt_id = a.id
    join public.responses r on r.attempt_module_id = am.id
    join public.questions q on q.id = r.question_id
    join public.skills s on s.id = q.skill_id
    join public.domains d on d.id = s.domain_id
    where a.user_id = (select auth.uid()) and r.is_correct is not null and q.subject = p_subject
    group by d.name
  ) x;
$$;

revoke all on function public.get_my_mistake_counts() from public, anon;
revoke all on function public.get_my_area_accuracy(text) from public, anon;
grant execute on function public.get_my_mistake_counts() to authenticated;
grant execute on function public.get_my_area_accuracy(text) to authenticated;
