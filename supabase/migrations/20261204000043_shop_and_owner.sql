-- 0043 The shop, and the owner on the leaderboard (owner request 4 Dec 2026).
--
-- Shop: students buy things for their profile with what they earned by practicing:
--   questions = questions answered correctly, each counted once, English and Math together
--   minutes   = time practicing, English and Math together (per attempt: start to finish or to the
--               last answer, 4 hours at most, the same count as "time practicing" on the profile)
-- A price is taken off the balance (balance = earned - spent); leaderboard numbers never change.
-- First items (owner's prices): a photo frame for 1,800 minutes, a name tag for 400 questions,
-- a profile background for 500 questions. Everything is free for the owner (the admin).
-- What someone wears shows on their dashboard profile, their public profile and the leaderboard.
--
-- Owner: the admin is listed on the leaderboard like everyone else (was hidden) and carries
-- "owner": true wherever a profile is shown, so the site can put an Owner tag on it.

create table private.shop_items (
  id text primary key,
  kind text not null check (kind in ('frame', 'name_tag', 'background')),
  name text not null,
  price integer not null check (price >= 0),
  currency text not null check (currency in ('questions', 'minutes')),
  sort smallint not null default 0,
  active boolean not null default true
);
alter table private.shop_items enable row level security;

insert into private.shop_items (id, kind, name, price, currency, sort) values
  ('deep-blue', 'name_tag', 'Deep blue', 400, 'questions', 1),
  ('ember-hall', 'background', 'Ember hall', 500, 'questions', 2),
  ('aurora-ring', 'frame', 'Aurora ring', 1800, 'minutes', 3);

create table private.shop_purchases (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null references private.shop_items (id),
  bought_at timestamptz not null default now(),
  price_paid integer not null check (price_paid >= 0),
  currency text not null check (currency in ('questions', 'minutes')),
  -- Shown on the profile. At most one worn item of each kind.
  worn boolean not null default true,
  primary key (user_id, item_id)
);
alter table private.shop_purchases enable row level security;

-- What one person earned so far.
create function private.shop_earned(p_user uuid)
returns table (questions integer, minutes integer)
language sql
stable
security definer
set search_path = ''
as $$
  with last_answer as (
    select am.attempt_id, max(r.updated_at) as at
    from public.attempts a
    join public.attempt_modules am on am.attempt_id = a.id
    join public.responses r on r.attempt_module_id = am.id
    where a.user_id = p_user and a.status in ('in_progress', 'completed')
    group by am.attempt_id
  )
  select
    (select count(distinct r.question_id)
      from public.attempts a
      join public.attempt_modules am on am.attempt_id = a.id
      join public.responses r on r.attempt_module_id = am.id
      where a.user_id = p_user and r.is_correct and a.status in ('in_progress', 'completed'))::integer,
    (select coalesce(sum(coalesce(least(14400, greatest(0, extract(epoch from (coalesce(a.finished_at, la.at) - a.started_at))))::integer, 0)), 0) / 60
      from public.attempts a
      left join last_answer la on la.attempt_id = a.id
      where a.user_id = p_user and a.status in ('in_progress', 'completed'))::integer;
$$;

-- What someone wears: {"frame": "aurora-ring", "nameTag": null, "background": "ember-hall"}.
create function private.worn_items(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'frame', max(i.id) filter (where i.kind = 'frame'),
    'nameTag', max(i.id) filter (where i.kind = 'name_tag'),
    'background', max(i.id) filter (where i.kind = 'background')
  )
  from private.shop_purchases pu
  join private.shop_items i on i.id = pu.item_id
  where pu.user_id = p_user and pu.worn;
$$;

-- The shop page: balance, and every item with its price for the caller (0 for the owner).
create function public.get_shop()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owner boolean;
  v_questions integer;
  v_minutes integer;
  v_spent_questions integer;
  v_spent_minutes integer;
begin
  if v_user is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  v_owner := private.is_admin();
  select e.questions, e.minutes into v_questions, v_minutes from private.shop_earned(v_user) e;
  select coalesce(sum(pu.price_paid) filter (where pu.currency = 'questions'), 0),
         coalesce(sum(pu.price_paid) filter (where pu.currency = 'minutes'), 0)
    into v_spent_questions, v_spent_minutes
  from private.shop_purchases pu where pu.user_id = v_user;

  return jsonb_build_object(
    'owner', v_owner,
    'earned', jsonb_build_object('questions', v_questions, 'minutes', v_minutes),
    'balance', jsonb_build_object(
      'questions', greatest(0, v_questions - v_spent_questions),
      'minutes', greatest(0, v_minutes - v_spent_minutes)),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'kind', i.kind, 'name', i.name,
        'price', case when v_owner then 0 else i.price end,
        'listPrice', i.price,
        'currency', i.currency,
        'owned', pu.item_id is not null,
        'worn', coalesce(pu.worn, false)
      ) order by i.sort, i.id)
      from private.shop_items i
      left join private.shop_purchases pu on pu.item_id = i.id and pu.user_id = v_user
      where i.active), '[]'::jsonb)
  );
end;
$$;

-- Buy one item. The price comes off the balance; the item is put on at once.
create function public.shop_buy(p_item text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_item private.shop_items;
  v_price integer;
  v_have integer;
begin
  if v_user is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  -- One purchase at a time per person, so two clicks can't spend the same balance twice.
  perform pg_advisory_xact_lock(hashtextextended('shop:' || v_user::text, 0));

  select * into v_item from private.shop_items i where i.id = p_item and i.active;
  if v_item.id is null then
    raise exception 'That isn’t in the shop.' using errcode = 'P0002';
  end if;
  if exists (select 1 from private.shop_purchases pu where pu.user_id = v_user and pu.item_id = v_item.id) then
    return public.get_shop();
  end if;

  v_price := case when private.is_admin() then 0 else v_item.price end;
  select case when v_item.currency = 'questions' then e.questions else e.minutes end
       - coalesce((select sum(pu.price_paid) from private.shop_purchases pu where pu.user_id = v_user and pu.currency = v_item.currency), 0)
    into v_have
  from private.shop_earned(v_user) e;
  if v_have < v_price then
    raise exception '% more % to go.', v_price - v_have,
      case when v_item.currency = 'questions' then 'correct answers' else 'minutes of practice' end
      using errcode = 'P0030';
  end if;

  update private.shop_purchases pu set worn = false
  from private.shop_items i
  where pu.user_id = v_user and pu.worn and i.id = pu.item_id and i.kind = v_item.kind;
  insert into private.shop_purchases (user_id, item_id, price_paid, currency)
  values (v_user, v_item.id, v_price, v_item.currency);
  return public.get_shop();
end;
$$;

-- Put a bought item on, or take it off.
create function public.shop_wear(p_item text, p_on boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_kind text;
begin
  select i.kind into v_kind
  from private.shop_purchases pu join private.shop_items i on i.id = pu.item_id
  where pu.user_id = v_user and pu.item_id = p_item;
  if v_kind is null then
    raise exception 'You don’t have that yet.' using errcode = '42501';
  end if;
  if coalesce(p_on, false) then
    update private.shop_purchases pu set worn = false
    from private.shop_items i
    where pu.user_id = v_user and pu.worn and i.id = pu.item_id and i.kind = v_kind and pu.item_id <> p_item;
  end if;
  update private.shop_purchases set worn = coalesce(p_on, false) where user_id = v_user and item_id = p_item;
  return public.get_shop();
end;
$$;

revoke all on function private.shop_earned(uuid) from public, anon, authenticated;
revoke all on function private.worn_items(uuid) from public, anon, authenticated;
revoke all on function public.get_shop() from public, anon;
revoke all on function public.shop_buy(text) from public, anon;
revoke all on function public.shop_wear(text, boolean) from public, anon;
grant execute on function public.get_shop() to authenticated;
grant execute on function public.shop_buy(text) to authenticated;
grant execute on function public.shop_wear(text, boolean) to authenticated;

-- The owner on the leaderboard --------------------------------------------------------------------
-- Same counting as 0036; the only change is that the admin is no longer left out.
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
  left join times t on t.user_id = p.id;
$$;

-- The three profile functions as in 0032, plus what the person wears and "owner".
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
    select t.*, 1 + (select count(*) from t t2 where t2.correct > t.correct) as rank,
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
      where r.pos <= least(greatest(p_limit, 1), 200) or r.id = (select auth.uid())
    ), '[]'::jsonb)
  );
$$;

create or replace function public.get_student_profile(p_user uuid, p_subject text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with t as (
    select * from private.subject_standings(p_subject) s
    where s.answered > 0 or s.id = (select auth.uid()) or s.id = p_user
  ),
  me as (select * from t where t.id = p_user)
  select case when not exists (select 1 from me) then null else jsonb_build_object(
    'id', p.id,
    'name', coalesce(nullif(btrim(p.display_name), ''), 'Student'),
    'avatar', p.avatar_path,
    'bio', p.bio,
    'joined', p.created_at,
    'correct', (select correct from me),
    'seconds', (select seconds from me),
    'answered', (select answered from me),
    'bestScore', (select best_score from me),
    'rank', 1 + (select count(*) from t where t.correct > (select correct from me)),
    'students', (select count(*) from t),
    'me', p.id = (select auth.uid()),
    'owner', p.role = 'admin'
  ) || private.worn_items(p.id) end
  from public.profiles p where p.id = p_user;
$$;

create or replace function public.get_my_banner(p_subject text)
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
  me as (select * from t where t.id = (select auth.uid()))
  select jsonb_build_object(
    'joined', (select created_at from public.profiles where id = (select auth.uid())),
    'bio', (select bio from public.profiles where id = (select auth.uid())),
    'correct', coalesce((select correct from me), 0),
    'seconds', coalesce((select seconds from me), 0),
    'answered', coalesce((select answered from me), 0),
    'bestScore', (select best_score from me),
    'rank', 1 + (select count(*) from t where t.correct > coalesce((select correct from me), 0)),
    'students', (select count(*) from t),
    'owner', (select private.is_admin())
  ) || private.worn_items((select auth.uid()));
$$;
