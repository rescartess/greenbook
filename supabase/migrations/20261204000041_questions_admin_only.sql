-- 0041 Only the admin reads the questions table directly (owner: "close it", 4 Dec 2026).
--
-- The rule from 0002 let every signed-in account read all published questions straight from the
-- table (wording, passages and choices; never the answers), without starting a test or practice.
-- Students get questions only through the test and practice functions, which count what is opened.
-- The rule is changed in place, never dropped, so the table is never open in between.

alter policy "Signed-in users read published questions" on public.questions
  using ((select private.is_admin()));
alter policy "Signed-in users read published questions" on public.questions
  rename to "Admins read questions";
