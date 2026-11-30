-- 0038 "All levels" in a topic mixes easy, medium and hard (owner request 30 Nov 2026: "when all
-- students pick all levels 1-20 it should include all difficulties but same questions for everybody").
--
-- Before, a topic's questions were numbered in the order they were added, which is easy, then medium,
-- then hard, so "All levels, 1-20" was almost always 20 easy questions.
-- Now, for "all" in a topic, each level is spread evenly over the whole list: the k-th of c questions
-- of a level sits near (k - 0.5) / c of the way through, nudged by a fixed amount taken from the
-- question's id so the pattern isn't easy, medium, hard, easy, medium, hard. The nudge is under one
-- step, so questions of the same level keep their own order. The same for every student; it changes
-- only when questions are added to or removed from the topic.
-- One level ("easy", "medium", "hard") and month practice sets keep the plain order, so their
-- numbering is exactly as before.

create or replace function private.topic_items(p_set_id uuid, p_difficulty text)
returns table (question_id uuid, difficulty text, n integer)
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select q.id, q.difficulty,
           row_number() over (order by m.sort_order, m.module_number, m.id, mq.position) as pos
    from public.modules m
    join public.module_questions mq on mq.module_id = m.id
    join public.questions q on q.id = mq.question_id
    where m.set_id = p_set_id
      and (q.status = 'published' or (q.status = 'draft' and (select private.is_admin())))
      and (p_difficulty = 'all' or q.difficulty = p_difficulty)
  ),
  spread as (
    select b.id, b.difficulty, b.pos,
           (row_number() over (partition by b.difficulty order by b.pos) - 0.5
             + 0.9 * (('x' || substr(md5(b.id::text), 1, 8))::bit(32)::bigint / 4294967296.0 - 0.5))
           / count(*) over (partition by b.difficulty) as place
    from base b
  ),
  mixed as (
    select p_difficulty = 'all' and exists (
      select 1 from public.question_sets s where s.id = p_set_id and s.kind = 'topic'
    ) as mix
  )
  select x.id, x.difficulty,
         (row_number() over (order by case when (select mix from mixed) then x.place else x.pos end, x.pos))::integer as n
  from spread x
  order by n;
$$;

revoke all on function private.topic_items(uuid, text) from public, anon, authenticated;
