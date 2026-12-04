# Migrations

Numbered .sql files that create and change the database. They are the ONLY way the database changes, and they run in name order.

- 0001 profiles, sign-up trigger, is_admin()
- 0002 content tables (questions, answers, sets, modules, score tables) and their security rules
- 0003 activity tables (attempts, responses, progress), read-own-rows rules
- 0004 official SAT domains and skills

Never edit a migration that has already run. Add a new file instead.
- 0005 move is_admin() and the sign-up trigger function into a private schema (not callable from the web)
- 0006 indexes on every foreign key; admin write rules split so each read checks one rule
- 0011 pause and exit: pause_test ("Save and exit" stops the clock; opening the test restarts it with the time left; no answers while paused), abandon_test ("Delete and exit" marks the attempt abandoned)

## Applying a migration
Each file is applied to the live project (greenbook, ref `pgpotvnyomwrlmnhzcmy`, Frankfurt) with Claude's Supabase connector, then the security and performance advisors are re-run.
After a migration, regenerate `core/db/types.ts`.
- 0007 test engine: start_full_test, get_test_state, save_response, finish_module, get_test_results (server keeps the clock, grades, picks the easier/harder module 2, records mistakes)
- 0008 ESTIMATED score tables (replace the rows when real tables exist)

Automated checks for the database live in `tests/db/` and run with `npm test`: every migration is applied to a throwaway in-memory Postgres and the rules are tested as a student and as an admin.
- 0009 admin tools: admin_create_test, admin_add_questions (all-or-nothing), admin_remove_from_module, admin_move_in_module (run with the admin's own rights)
- 0010 practice and mistakes: start_practice, get_practice_state, check_practice_answer (instant feedback), finish_practice, get_mistakes, retry_mistake (two right in a row clears it), admin_create_set (topic/monthly). Practice only grades questions from published topic/monthly sets or the student's own mistakes, so full-test answers stay secret.
- 0012 topic practice: the ten English topics (sets of kind 'topic', hidden until published), question_sets.sort_order/description, attempts.check_mode ('each' or 'end') and attempts.options. New: list_topics, get_topic, start_topic_practice (level, range, check mode, optional timer; same fixed order for everyone), save_practice_response. Re-created: check_practice_answer (refused in check-at-the-end practices, while paused, after time is up), finish_practice (grades unchecked answers), get_practice_state (picks, marks, clock, options; all answers after finishing).
- 0013 results and review: get_test_results adds each question's Mark for Review flag, type and startedAt; start_topic_practice allows up to 600 questions; remove_attempt ("Delete this attempt": a finished test is marked abandoned and leaves results and the dashboard).
- 0014 pictures and import: public storage bucket question-images (only admins upload or change), admin_import_questions (batch import into a topic, skips questions whose source exists), questions_source index; get_practice_state, get_test_results and get_mistakes now include each question's picture ('image').
- 0015 admins can look up question pictures (needed to replace a picture on a rerun of an import).
- 0016 invite code: private.invite_code (code + secret), invite_code_password (email + code gives the student's password and sets it on an existing student account; refuses admins), admin_get_invite_code, admin_set_invite_code.

## About the security advisor
It lists the student-facing functions (start_full_test, save_response, finish_module, get_test_state,
get_test_results, start_practice, get_practice_state, check_practice_answer, finish_practice, get_mistakes,
retry_mistake, list_topics, get_topic, start_topic_practice, save_practice_response, remove_attempt) as "signed-in users can execute a SECURITY DEFINER function". That is on purpose: they are the
only way students write activity, and each one checks the caller owns the attempt before doing anything.
Helper functions live in the `private` schema and can't be called from the website.
- 0017 SQB collection: question_sets.collection ('books'/'sqb'), 10 SQB topic sets, list_topics(subject, collection), get_topic returns collection, imports keep the explanation.
- 0018 get_mistakes also returns the practice (question set) each mistake comes from, so Mistakes lists practices first.
- 0025 leaderboard: list_leaderboard and get_student_profile (read-only public stats: name, photo, bio, time practicing, questions answered, best score, rank; no email or role; admins hidden)
- 0029 invite code: never changes the password of an existing account (closes an account takeover); P0015 for accounts that join with Google or a link. Also revokes PUBLIC/anon EXECUTE on bump_question_version.
- 0030 security hardening: no table rights for anon; no TRUNCATE/REFERENCES/TRIGGER for authenticated; display_name 1–40; delete_my_account(); wrong class codes counted (private.code_failures) and limited to 20 per 10 minutes (P0016).
- 0032 per-subject leaderboard: time practicing and questions answered count only the page's subject; the leaderboard, profiles and banner list only students with an answer in that subject (plus the caller), so the Math board is no longer filled by English-only students.
- 0033 a practice is not a test: finish_module and get_test_state (the full-test functions) refuse practice attempts; before, they closed a practice as if it were a test and wrote a 200–800 score on it. A practice ends with finish_practice.
- 0034 staff-looking names, second pass: private.reserved_name also refuses a name when one of its words is a staff word ("QuantumTest Admin", "admin_2") or the site's name appears anywhere in it ("QuantumTestOfficial"); ordinary names that only contain those letters (Admina, Badminton) stay allowed.
- 0035 photo file limit: a student can keep at most 3 files in their folder of the `avatars` bucket (the site keeps one); `private.my_photo_file_count()` counts for the caller, and the insert rule on storage refuses a 4th. Tried on the live database inside a rolled-back transaction, because the in-memory tests have no storage.
- 0036 leaderboard numbers in one pass: `private.subject_standings` reads the subject's attempts and answers once and adds them up per student, instead of four questions per student. Same columns and numbers (compared on the live data before applying).
- 0037 picture changes: `admin_replace_picture` gives a question another picture and writes the old path to `private.picture_changes`; `admin_restore_picture` puts the first one back. Used by Admin › Pictures to swap SQB crops for College Board's own drawings.
- 0038 mixed levels in topics: "All levels" spreads easy, medium and hard evenly over a topic (`private.topic_items`), the same order for every student; single levels and month sets keep the plain order.
- 0039 flagged accounts: `private.account_flags` and `private.review_account` flag (never block) a student who opens 600 questions in 24 hours or 1,500 in 7 days, starts 12 tests or practices in an hour, or finishes without answering 3 times in a day (or 200 questions that way). Triggers on `attempt_modules` (insert) and `attempts` (finished) run it; errors there only warn. Admin only: `admin_count_flags`, `admin_list_flags`, `admin_check_flags`.
- 0040 a student's own counts: `get_my_mistake_counts` (per subject) and `get_my_area_accuracy(subject)`, so student pages no longer join the questions table.
- 0041 questions table for the admin only: the read rule on `public.questions` lets only admins through; students get questions through the test and practice functions.
- 0042 limits: a practice holds 250 questions (`start_topic_practice`), an account opens 400 questions in 24 hours (`private.limit_opened_questions` on `attempt_modules`, first module only) and starts 15 tests and practices an hour (`private.limit_new_attempts`); the day flag of 0039 moves to 400.
- 0043 the shop and the owner: `private.shop_items`, `private.shop_purchases`, `get_shop`, `shop_buy`, `shop_wear` (balance = correct answers and minutes earned, minus what was spent; free for the admin); `subject_standings` no longer leaves the admin out; `list_leaderboard`, `get_student_profile` and `get_my_banner` also send `owner` and what the person wears (`frame`, `nameTag`, `background`).
- 0044 the owner's row always comes with `list_leaderboard`, at its real rank.
- 0045 a record of question fixes: `private.question_fixes` keeps a question's rows as they were before a correction (`private.record_question_fix(question_id, note)`).
- 0046 bans: `private.bans`; `public.check_request()` runs before every Data API request (PostgREST's pre-request hook, set on the `authenticator` role at the end of the file) and stops a banned account with P0040; admins are never stopped. Admin only: `admin_set_ban(user, banned)` (logged in `private.moderation_log`), `admin_list_bans()` (also says whether the hook ran for this request). The in-memory tests have no `authenticator` role, so they call `check_request()` directly; on the live database the hook was switched on after a dry run and checked with real requests.
