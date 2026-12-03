-- 0045 A record of fixes to question content (owner request 4 Dec 2026: "go through all the math
-- questions ... fix all mistakes"; the owner chose "fix clear ones, list the rest").
--
-- Before a question's wording, choices, type, picture or answer key is corrected, the row as it
-- was is copied here with a note saying what was wrong. Nothing is ever deleted from this table,
-- so every fix can be read later and undone by hand. Only the database owner writes it.

create table private.question_fixes (
  id bigint generated always as identity primary key,
  question_id uuid not null references public.questions (id) on delete cascade,
  fixed_at timestamptz not null default now(),
  note text not null,
  -- The question and its answer row exactly as they were before the fix.
  old_question jsonb not null,
  old_answer jsonb
);
create index question_fixes_question on private.question_fixes (question_id);
alter table private.question_fixes enable row level security;

-- Copies the current rows of one question into the record. Call it right before changing them.
create function private.record_question_fix(p_question uuid, p_note text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into private.question_fixes (question_id, note, old_question, old_answer)
  select q.id, p_note, to_jsonb(q), (select to_jsonb(a) from public.question_answers a where a.question_id = q.id)
  from public.questions q where q.id = p_question;
$$;
revoke all on function private.record_question_fix(uuid, text) from public, anon, authenticated;
