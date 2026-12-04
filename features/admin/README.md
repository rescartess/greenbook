# features/admin

The owner's admin area at `/admin`. Only accounts with role `admin` can open it: everyone else gets "not found",
and the database rules block their writes anyway.

- `/admin`: all tests, including drafts. "New test" creates module 1 plus an easier and a harder module 2.
- `/admin/tests/[setId]`: modules and questions with topic, difficulty and answer; move questions up/down, take
  them out of a module, add a missing module 2, publish or hide the test (publishing is refused while a module or answer is missing).
- `/admin/modules/[moduleId]/add`: write one new question with a live preview.
- `/admin/modules/[moduleId]/import`: paste a JSON list; everything is checked first and nothing is added unless all pass.
- `/admin/questions/[externalId]` and `/edit`: preview and edit one question.

Writes go through database functions (`supabase/migrations/..._admin_tools.sql`) so each step is all-or-nothing.

## Students (owner request, 27 Nov 2026)

- `/admin/students`: totals (students, new this week, active today and this week, time practicing, questions
  answered), then everyone with search, sort (last active, most time, most answered, newest, name) and
  "Download list" (a CSV file for Excel or Google Sheets). Phones get one card per student.
- `/admin/students/[id]`: photo, email, how they sign in (Google, class code, email link), bio, joined, last
  active, target score, SAT date; time, answers, accuracy, finished vs not finished; English and Math side by
  side (best and latest full test); the last 30 days as bars; topics weakest first (3+ answers); recent tests and
  practices. "Public profile" opens what other students see.
- Data: `admin_list_students` and `admin_get_student` (migration 0026), admin only, read only, never answers.
  Labels in `student-format.ts`, times in Tashkent time.
- The top menu (`AdminNav`): Students, Flagged, Tests, Import, Backup, Pictures.

## Flagged (owner request, 4 Dec 2026)

- `/admin/flags`: accounts that may be copying questions. Each card says who, why ("Opened 1,227 questions in 24 hours"),
  what they opened and answered in the last 24 hours and 7 days, with "Open student" and "Mark as checked".
  Below: what gets an account flagged, and the ones checked earlier.
- A red number next to Flagged in the menu and a red line on top of the other admin pages show while a flag waits.
- Flags block nobody (the limits of migration 0042 do that). Marking as checked closes the student's flags; counting for them starts again from then.
- Data: `admin_count_flags`, `admin_list_flags`, `admin_check_flags` (migration 0039), admin only. The rules run in the
  database when a student opens or finishes a test or practice. Wording in `flag-format.ts` (tested), loading in `flags.ts`.
- Preview with made-up accounts: `/dev/pages/flags`.

## Ban and unban (owner request, 4 Dec 2026)

- `BanButton` sits on each card and each "Checked earlier" row of Admin › Flagged and on every student's page (`/admin/students/[id]`). Ban asks once more
  ("Yes, ban"); Unban is one tap. A red "Banned" label shows next to the name there and in the students list, which also gets a
  "Banned: n" filter while anyone is banned.
- A banned student sees "Account paused" (`/paused`) on every page and the database refuses every request they make. Nothing of
  theirs is deleted; unban brings it all back. Admins can't be banned. A ban is not a flag: marking as checked doesn't unban.
- Data: `admin_set_ban`, `admin_list_bans` (migration 0046), loading in `bans.ts`, action `setBan`. Every ban and unban is written
  to `private.moderation_log`.
- `BansOffNote`: a red line on those pages if the database says its ban check did not run for the request (the hook was switched
  off). It should never show; if it does, bans are not working.

## Backup (28 Nov 2026)
`/admin/backup`: one button downloads `QuantumTest backup <date>.zip` with every question, answer, explanation, picture, topic and full test (no student data).

`/admin/pictures`: swaps SQB picture crops for College Board's own drawings. "Check pictures" reads our SQB pictures and College Board's question bank in the admin's browser and shows ours next to theirs; "Swap" uploads each drawing to `question-images/cb/` and points the question at it (`admin_replace_picture`, migration 0037, which writes down the old path); "Put the old pictures back" undoes it (`admin_restore_picture`). Logic: `cb-pictures.ts` (tested), `svg-dom.ts` (browser step). Wording and answers are never touched.
- `<Subject> topics (QuantumTest).json`, `<Subject> topics (SQB).json`, `<Subject> full tests.json`: import files that `/admin/import` loads back (topics first, then tests; tests come back hidden, publish the ones listed in manifest.json).
- `raw.json`: the exact rows (ids, drafts, questions in no set). `manifest.json`: counts and what was published. `README.txt`: restore steps.
- `backup.ts` arranges the rows (tested in `backup.test.ts`, which also checks the files pass the import checker); `BackupPanel.tsx` reads the tables 1,000 rows at a time, copies the pictures and zips with fflate.
