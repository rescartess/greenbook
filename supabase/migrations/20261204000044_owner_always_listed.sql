-- 0044 The owner's row is always on the leaderboard (owner request 4 Dec 2026: "on the leaderboard I
-- want the owner tag visible on me, visible for everyone").
--
-- The list holds the top 50 and the caller's own row. The owner was 143rd in English when 0043 went
-- live, so no student would have seen the Owner tag. The owner's row now comes with the list for
-- everyone, at its real rank, once the owner has an answer in the subject (the rule for everybody).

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
      where r.pos <= least(greatest(p_limit, 1), 200) or r.id = (select auth.uid()) or p.role = 'admin'
    ), '[]'::jsonb)
  );
$$;
