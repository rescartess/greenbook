-- 0039 Flag accounts that may be copying questions (owner request 4 Dec 2026).
--
-- Nothing is blocked here. When an account does far more than a studying student does, it is
-- written to private.account_flags and the admin sees it under Admin › Flagged, with a red count
-- in the admin menu, until the admin marks it as checked.
--
-- The rules (numbers come from the site's first ten days, 244 active students):
--   opened_day      600 or more questions opened in 24 hours   (4 students ever; a usual day is 47)
--   opened_week     1,500 or more questions opened in 7 days   (1 student ever)
--   rapid_starts    12 or more tests or practices started in one hour (the busiest student: 11)
--   blank_finishes  finished without answering (under 1 answer in 10), which shows the answers:
--                   3 or more times in 24 hours, or 200 or more questions that way
--                   (nobody did it 3 times in a day so far)
-- "Opened" counts every question put in a test or practice the student started, answered or not.
-- After the admin marks a student as checked, counting for that student starts again from that
-- moment (for every rule), so the same activity is never flagged twice.

create table private.account_flags (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  rule text not null check (rule in ('opened_day', 'opened_week', 'rapid_starts', 'blank_finishes')),
  -- The highest number seen while the flag was open (questions, or starts for rapid_starts).
  amount integer not null,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  checked_at timestamptz,
  checked_by uuid
);
-- One open flag per student and rule; it grows instead of repeating.
create unique index account_flags_open on private.account_flags (user_id, rule) where checked_at is null;
create index account_flags_user on private.account_flags (user_id);
-- No rules on purpose: only the functions below read or write it.
alter table private.account_flags enable row level security;

-- Where counting starts: the start of the rule's time window, or the last time the admin marked
-- this student as checked, whichever is later.
create function private.flag_window_start(p_user uuid, p_window interval)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    now() - p_window,
    coalesce((select max(f.checked_at) from private.account_flags f where f.user_id = p_user), '-infinity'::timestamptz)
  );
$$;

create function private.raise_flag(p_user uuid, p_rule text, p_amount integer)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into private.account_flags as f (user_id, rule, amount)
  values (p_user, p_rule, p_amount)
  on conflict (user_id, rule) where checked_at is null
  do update set amount = greatest(f.amount, excluded.amount), last_at = now();
$$;

-- Looks at one student's recent activity and raises the flags that apply. Admins are never flagged.
create function private.review_account(p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_opened_day constant integer := 600;
  c_opened_week constant integer := 1500;
  c_rapid_starts constant integer := 12;
  c_blank_times constant integer := 3;
  c_blank_questions constant integer := 200;
  v_since timestamptz;
  v_amount integer;
  v_times integer;
begin
  if p_user is null or not exists (select 1 from public.profiles p where p.id = p_user and p.role = 'student') then
    return;
  end if;

  v_since := private.flag_window_start(p_user, interval '24 hours');
  select coalesce(sum(cardinality(am.question_ids)), 0) into v_amount
  from public.attempts a join public.attempt_modules am on am.attempt_id = a.id
  where a.user_id = p_user and am.started_at > v_since;
  if v_amount >= c_opened_day then
    perform private.raise_flag(p_user, 'opened_day', v_amount);
  end if;

  v_since := private.flag_window_start(p_user, interval '7 days');
  select coalesce(sum(cardinality(am.question_ids)), 0) into v_amount
  from public.attempts a join public.attempt_modules am on am.attempt_id = a.id
  where a.user_id = p_user and am.started_at > v_since;
  if v_amount >= c_opened_week then
    perform private.raise_flag(p_user, 'opened_week', v_amount);
  end if;

  v_since := private.flag_window_start(p_user, interval '1 hour');
  select count(*) into v_amount from public.attempts a where a.user_id = p_user and a.started_at > v_since;
  if v_amount >= c_rapid_starts then
    perform private.raise_flag(p_user, 'rapid_starts', v_amount);
  end if;

  -- Finished (raw_correct is written only when a test or practice is finished, and stays after
  -- "Delete this attempt") with at least 10 questions and fewer than 1 answer in 10.
  v_since := private.flag_window_start(p_user, interval '24 hours');
  select count(*), coalesce(sum(x.total), 0) into v_times, v_amount
  from (
    select
      (select coalesce(sum(cardinality(am.question_ids)), 0) from public.attempt_modules am where am.attempt_id = a.id) as total,
      (select count(*) from public.attempt_modules am join public.responses r on r.attempt_module_id = am.id
        where am.attempt_id = a.id and r.answer is not null) as answered
    from public.attempts a
    where a.user_id = p_user and a.raw_correct is not null and a.finished_at > v_since
  ) x
  where x.total >= 10 and x.answered * 10 < x.total;
  if v_times >= c_blank_times or v_amount >= c_blank_questions then
    perform private.raise_flag(p_user, 'blank_finishes', v_amount);
  end if;
end;
$$;

-- Runs after a test or practice module is opened, and after a test or practice is finished.
-- A mistake in here must never stop a student's test, so errors become a warning in the logs.
create function private.watch_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if tg_table_name = 'attempts' then
    v_user := new.user_id;
  else
    select a.user_id into v_user from public.attempts a where a.id = new.attempt_id;
  end if;
  perform private.review_account(v_user);
  return null;
exception when others then
  raise warning 'account flags skipped: %', sqlerrm;
  return null;
end;
$$;

create trigger attempt_modules_watch_account
  after insert on public.attempt_modules
  for each row execute function private.watch_account();

create trigger attempts_watch_account
  after update of status on public.attempts
  for each row when (new.status = 'completed' and old.status is distinct from new.status)
  execute function private.watch_account();

-- For the red count in the admin menu: how many students have an unchecked flag.
create function public.admin_count_flags()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can see flags' using errcode = '42501';
  end if;
  return (select count(distinct f.user_id) from private.account_flags f where f.checked_at is null);
end;
$$;

-- Admin › Flagged: students with an unchecked flag (newest first), then the last 30 checked ones.
-- Each student comes with the last 24 hours and 7 days in numbers, to judge at a glance.
create function public.admin_list_flags()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not private.is_admin() then
    raise exception 'Only admins can see flags' using errcode = '42501';
  end if;

  with groups as (
    select f.user_id, (f.checked_at is null) as is_open,
           -- Flags checked in one click share one moment; open flags make one group.
           f.checked_at,
           min(f.first_at) as first_at, max(f.last_at) as last_at,
           jsonb_agg(jsonb_build_object('rule', f.rule, 'amount', f.amount, 'firstAt', f.first_at, 'lastAt', f.last_at)
             order by f.first_at) as reasons
    from private.account_flags f
    group by f.user_id, f.checked_at
  ),
  shown as (
    (select * from groups where is_open)
    union all
    (select * from groups where not is_open order by checked_at desc limit 30)
  ),
  opened as (
    select a.user_id,
           coalesce(sum(cardinality(am.question_ids)) filter (where am.started_at > now() - interval '24 hours'), 0) as day,
           coalesce(sum(cardinality(am.question_ids)), 0) as week
    from public.attempts a join public.attempt_modules am on am.attempt_id = a.id
    where a.user_id in (select user_id from shown) and am.started_at > now() - interval '7 days'
    group by a.user_id
  ),
  answered as (
    select a.user_id,
           count(*) filter (where r.updated_at > now() - interval '24 hours') as day,
           count(*) as week
    from public.attempts a
    join public.attempt_modules am on am.attempt_id = a.id
    join public.responses r on r.attempt_module_id = am.id
    where a.user_id in (select user_id from shown) and r.answer is not null and r.updated_at > now() - interval '7 days'
    group by a.user_id
  )
  select jsonb_build_object(
    'open', (select count(*) from groups where is_open),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'userId', s.user_id,
      'name', coalesce(nullif(btrim(p.display_name), ''), split_part(u.email, '@', 1), 'Student'),
      'email', u.email,
      'avatar', p.avatar_path,
      'joined', p.created_at,
      'via', private.sign_in_method(s.user_id),
      'open', s.is_open,
      'checkedAt', s.checked_at,
      'firstAt', s.first_at,
      'lastAt', s.last_at,
      'reasons', s.reasons,
      'openedDay', coalesce(o.day, 0),
      'openedWeek', coalesce(o.week, 0),
      'answeredDay', coalesce(w.day, 0),
      'answeredWeek', coalesce(w.week, 0)
    ) order by s.is_open desc, coalesce(s.checked_at, s.last_at) desc)
    from shown s
    join public.profiles p on p.id = s.user_id
    join auth.users u on u.id = s.user_id
    left join opened o on o.user_id = s.user_id
    left join answered w on w.user_id = s.user_id), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

-- "Mark as checked": closes every open flag of one student. Returns how many were closed.
create function public.admin_check_flags(p_user uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not private.is_admin() then
    raise exception 'Only admins can check flags' using errcode = '42501';
  end if;
  update private.account_flags
  set checked_at = now(), checked_by = (select auth.uid())
  where user_id = p_user and checked_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.flag_window_start(uuid, interval) from public, anon, authenticated;
revoke all on function private.raise_flag(uuid, text, integer) from public, anon, authenticated;
revoke all on function private.review_account(uuid) from public, anon, authenticated;
revoke all on function private.watch_account() from public, anon, authenticated;
revoke all on function public.admin_count_flags() from public, anon;
revoke all on function public.admin_list_flags() from public, anon;
revoke all on function public.admin_check_flags(uuid) from public, anon;
grant execute on function public.admin_count_flags() to authenticated;
grant execute on function public.admin_list_flags() to authenticated;
grant execute on function public.admin_check_flags(uuid) to authenticated;

-- Look once at everyone active in the last 7 days, so flags don't wait for their next practice.
do $$
declare
  v_user uuid;
begin
  for v_user in select distinct a.user_id from public.attempts a where a.started_at > now() - interval '8 days' loop
    perform private.review_account(v_user);
  end loop;
end
$$;
