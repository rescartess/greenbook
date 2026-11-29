-- 0033 A practice is not a test (found in the audit of 30 Nov 2026).
--
-- finish_module and get_test_state are the full-test functions, but they also accepted a practice:
-- finish_module closed it as if it were a test module and wrote a 200–800 score (500) on it, and
-- opening get_test_state on a timed practice whose time was up did the same. Nothing on the site
-- showed that score, but a practice must end through finish_practice and never carry one.
--
-- Both functions are re-created exactly as they were, plus one check each. Timed tests behave as before.

CREATE OR REPLACE FUNCTION public.finish_module(p_attempt_module_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_am public.attempt_modules;
begin
  v_am := private.own_attempt_module(p_attempt_module_id);
  if v_am.id is null then
    raise exception 'This test isn’t yours.' using errcode = '42501';
  end if;
  -- 0033: a practice ends with finish_practice, never here.
  if (select mode from public.attempts where id = v_am.attempt_id) <> 'timed' then
    raise exception 'This isn’t a test.' using errcode = 'P0009';
  end if;
  perform private.close_module(v_am.id);
  return (select status from public.attempts where id = v_am.attempt_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_test_state(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_attempt public.attempts;
  v_am public.attempt_modules;
  v_module public.modules;
  v_title text;
  v_count integer;
begin
  -- 0033: timed tests only (a practice has get_practice_state).
  select * into v_attempt from public.attempts
  where id = p_attempt_id and mode = 'timed' and (user_id = (select auth.uid()) or (select private.is_admin()));
  if v_attempt.id is null then
    raise exception 'This test isn’t yours.' using errcode = '42501';
  end if;

  perform private.close_expired(v_attempt.id);
  select * into v_attempt from public.attempts where id = p_attempt_id;
  select title into v_title from public.question_sets where id = v_attempt.set_id;

  if v_attempt.status <> 'in_progress' then
    return jsonb_build_object('attemptId', v_attempt.id, 'status', v_attempt.status, 'title', v_title, 'subject', v_attempt.subject, 'part', v_attempt.part);
  end if;

  select * into v_am from public.attempt_modules
  where attempt_id = v_attempt.id and submitted_at is null
  order by started_at desc limit 1;

  -- Coming back after "Save and exit": restart the clock with the time that was left.
  if v_am.paused_remaining_sec is not null and v_attempt.user_id = (select auth.uid()) then
    update public.attempt_modules
    set deadline_at = now() + make_interval(secs => v_am.paused_remaining_sec), paused_remaining_sec = null
    where id = v_am.id
    returning * into v_am;
  end if;
  select * into v_module from public.modules where id = v_am.module_id;
  select count(*) into v_count from public.attempt_modules where attempt_id = v_attempt.id;

  return jsonb_build_object(
    'attemptId', v_attempt.id,
    'status', v_attempt.status,
    'title', v_title,
    'subject', v_attempt.subject,
    'part', v_attempt.part,
    'module', jsonb_build_object(
      'attemptModuleId', v_am.id,
      'number', v_module.module_number,
      'deadlineAt', v_am.deadline_at,
      'serverNow', now(),
      'isLast', v_attempt.part <> 'full' or v_module.module_number = 2 or not exists (
        select 1 from public.modules m where m.set_id = v_attempt.set_id and m.module_number = 2
      )
    ),
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.id,
        'position', ord.n,
        'type', q.type,
        'passage', q.passage,
        'prompt', q.prompt,
        'choices', q.choices,
        'imagePath', q.image_path
      ) order by ord.n), '[]'::jsonb)
      from unnest(v_am.question_ids) with ordinality as ord(question_id, n)
      join public.questions q on q.id = ord.question_id
    ),
    'responses', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'questionId', r.question_id,
        'answer', r.answer,
        'marked', r.marked_for_review,
        'eliminated', to_jsonb(r.eliminated)
      )), '[]'::jsonb)
      from public.responses r where r.attempt_module_id = v_am.id
    )
  );
end;
$function$;
