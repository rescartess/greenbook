-- 0042 Limits on how much one account can open (owner's numbers, 4 Dec 2026).
--
--   1. A practice holds at most 250 questions (was 600).
--   2. An account opens at most 400 questions in 24 hours, tests and practices together.
--      "Opened" counts every question put in a test or practice the student started.
--   3. An account starts at most 15 tests and practices in one hour, together
--      (was 20 practices and 10 tests).
-- Admins are not limited. Every message uses P0020, which the start buttons already show.
-- Before: one account could open about 12,000 questions an hour, more than the whole bank.
-- In the site's first ten days 7 of 244 students ever opened more than 400 in a day and the
-- busiest hour had 11 starts.

-- 1. A practice holds at most 250 questions ------------------------------------------------------
create or replace function public.start_topic_practice(p_set_id uuid, p_difficulty text, p_from integer, p_count integer, p_check_mode text, p_minutes integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_set public.question_sets;
  v_ids uuid[];
  v_attempt uuid;
begin
  if v_user is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  select * into v_set from public.question_sets
  where id = p_set_id and kind in ('topic', 'monthly') and (published or (select private.is_admin()));
  if v_set.id is null then
    raise exception 'This topic isn’t available.' using errcode = 'P0002';
  end if;
  if p_difficulty is null or p_difficulty not in ('all', 'easy', 'medium', 'hard') then
    raise exception 'Pick a difficulty.' using errcode = '22023';
  end if;
  if p_check_mode is null or p_check_mode not in ('each', 'end') then
    raise exception 'Pick when to check answers.' using errcode = '22023';
  end if;
  if p_from is null or p_from < 1 or p_count is null or p_count < 1 or p_count > 250 then
    raise exception 'Pick between 1 and 250 questions.' using errcode = 'P0020';
  end if;
  if p_minutes is not null and (p_minutes < 1 or p_minutes > 300) then
    raise exception 'Set the timer between 1 and 300 minutes.' using errcode = '22023';
  end if;

  select array_agg(i.question_id order by i.n) into v_ids
  from private.topic_items(p_set_id, p_difficulty) i
  where i.n >= p_from and i.n < p_from + p_count;
  if v_ids is null then
    raise exception 'There are no questions in that range.' using errcode = 'P0002';
  end if;

  insert into public.attempts (user_id, set_id, subject, mode, check_mode, options)
  values (v_user, p_set_id, v_set.subject, 'practice', p_check_mode, jsonb_build_object(
    'difficulty', p_difficulty, 'from', p_from, 'to', p_from + cardinality(v_ids) - 1, 'minutes', p_minutes
  ))
  returning id into v_attempt;
  insert into public.attempt_modules (attempt_id, module_id, question_ids, deadline_at)
  values (v_attempt, null, v_ids, case when p_minutes is not null then now() + make_interval(mins => p_minutes) end);
  return v_attempt;
end;
$$;

-- 2. At most 400 questions opened in 24 hours ----------------------------------------------------
-- Checked when the first module of a test or practice is opened. Module 2 of a test that is
-- already running is never stopped, so a test can end a few questions over.
-- Also the backstop for the 250 rule, whichever function starts the practice.
create function private.limit_opened_questions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_day constant integer := 400;
  c_practice constant integer := 250;
  v_attempt public.attempts;
  v_new integer := coalesce(cardinality(new.question_ids), 0);
  v_opened integer;
begin
  select * into v_attempt from public.attempts a where a.id = new.attempt_id;
  if v_attempt.id is null
    or exists (select 1 from public.profiles p where p.id = v_attempt.user_id and p.role = 'admin')
    or exists (select 1 from public.attempt_modules am where am.attempt_id = new.attempt_id) then
    return new;
  end if;

  if v_attempt.mode = 'practice' and v_new > c_practice then
    raise exception 'A practice holds up to % questions. Pick fewer.', c_practice using errcode = 'P0020';
  end if;

  select coalesce(sum(cardinality(am.question_ids)), 0) into v_opened
  from public.attempts a join public.attempt_modules am on am.attempt_id = a.id
  where a.user_id = v_attempt.user_id and am.started_at > now() - interval '24 hours';

  if v_opened >= c_day then
    raise exception 'That’s % questions in a day. Take a break and come back later.', c_day using errcode = 'P0020';
  end if;
  if v_opened + v_new > c_day then
    if v_attempt.mode = 'practice' then
      raise exception 'You have % questions left today (% a day). Pick fewer, or come back later.', c_day - v_opened, c_day using errcode = 'P0020';
    end if;
    raise exception 'You have % questions left today (% a day), and this needs more. Come back later.', c_day - v_opened, c_day using errcode = 'P0020';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_opened_questions() from public, anon, authenticated;

create trigger attempt_modules_daily_limit
  before insert on public.attempt_modules
  for each row execute function private.limit_opened_questions();

-- 3. At most 15 starts in one hour, tests and practices together ---------------------------------
create or replace function private.limit_new_attempts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent int;
begin
  if exists (select 1 from public.profiles p where p.id = new.user_id and p.role = 'admin') then
    return new;
  end if;
  select count(*) into v_recent
  from public.attempts a
  where a.user_id = new.user_id
    and a.started_at > now() - interval '1 hour';
  if v_recent >= 15 then
    raise exception 'That’s 15 tests and practices in an hour. Take a break and try again later.' using errcode = 'P0020';
  end if;
  return new;
end;
$$;

-- 4. The day flag follows the new limit: an account that uses all 400 questions of a day is flagged
--    (it was 600, which the limit no longer allows). The other rules stay as in 0039.
create or replace function private.review_account(p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_opened_day constant integer := 400;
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
