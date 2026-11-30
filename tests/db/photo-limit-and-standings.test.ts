import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

const ADMIN = "aaaaaaaa-0000-4000-8000-0000000000d1";
const S1 = "bbbbbbbb-0000-4000-8000-0000000000d2";
const S2 = "bbbbbbbb-0000-4000-8000-0000000000d3";
let t: Awaited<ReturnType<typeof freshDatabase>>;

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  await t.addUser(S1);
  await t.addUser(S2);
});

describe("photo file count (0035)", () => {
  // The storage rule itself is tried on the live database in a rolled-back transaction: there is no
  // storage here. This checks who may ask, and that nothing breaks where storage is missing.
  it("a student may ask for their own count; a visitor may not", async () => {
    await t.actAs(S1);
    expect((await t.one<{ n: number }>(`select private.my_photo_file_count() n`)).n).toBe(0);
    await t.db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);`);
    await expect(t.db.query(`select private.my_photo_file_count()`)).rejects.toThrow(/permission denied/);
  });
});

describe("leaderboard numbers in one pass (0036)", () => {
  // The old way of counting, kept here word for word as the reference.
  const OLD = `
    select p.id,
      (select count(distinct r.question_id) from public.responses r
        join public.attempt_modules am on am.id = r.attempt_module_id join public.attempts a on a.id = am.attempt_id
        where a.user_id = p.id and a.subject = $1 and r.is_correct and a.status in ('in_progress', 'completed'))::integer correct,
      coalesce((select sum(private.attempt_seconds(a.id)) from public.attempts a
        where a.user_id = p.id and a.subject = $1 and a.status in ('in_progress', 'completed')), 0)::integer seconds,
      (select count(*) from public.responses r
        join public.attempt_modules am on am.id = r.attempt_module_id join public.attempts a on a.id = am.attempt_id
        where a.user_id = p.id and a.subject = $1 and r.answer is not null and a.status in ('in_progress', 'completed'))::integer answered,
      (select max(a.scaled_score) from public.attempts a
        where a.user_id = p.id and a.subject = $1 and a.mode = 'timed' and a.status = 'completed') best_score
    from public.profiles p where p.role = 'student' order by p.id`;

  it("gives the same numbers as counting student by student", async () => {
    await t.actAs(ADMIN);
    const skill = (await t.one<{ id: number }>(`select id from public.skills where slug = 'english-transitions'`)).id;
    const topic = (await t.one<{ id: string }>(`select public.admin_create_set('topic', 'Transitions', 'english', $1, null) id`, [skill])).id;
    const mod = (await t.one<{ id: string }>(`select id from public.modules where set_id = $1`, [topic])).id;
    const items = [1, 2, 3, 4].map((n) => ({
      prompt: `T${n}`,
      choices: [
        { id: "A", text: "a" },
        { id: "B", text: "b" },
      ],
      answer: "A",
      explanation: "why",
      skill_id: skill,
      difficulty: "easy",
    }));
    await t.db.query(`select public.admin_add_questions($1, $2)`, [mod, JSON.stringify(items)]);
    const full = (await t.one<{ id: string }>(`select public.admin_create_test('Full', 'english', 32) id`)).id;
    for (const m of (await t.db.query<{ id: string }>(`select id from public.modules where set_id = $1`, [full])).rows) {
      await t.db.query(`select public.admin_add_questions($1, $2)`, [m.id, JSON.stringify(items.map((i) => ({ ...i, prompt: `F${m.id}${i.prompt}` })))]);
    }
    await t.db.query(`update public.questions set status = 'published'`);
    await t.db.query(`update public.question_sets set published = true`);

    type P = { attemptModuleId: string; questions: { id: string }[] };
    // S1: a finished practice (2 right, 1 wrong), the same questions again (must count once), and a practice left open.
    await t.actAs(S1);
    for (const picks of [["A", "A", "B"], ["A", "B", "A"]]) {
      const id = (await t.one<{ id: string }>(`select public.start_topic_practice($1, 'all', 1, 3, 'each', null, 'p') id`, [topic])).id;
      const s = (await t.one<{ s: P }>(`select public.get_practice_state($1) s`, [id])).s;
      for (let i = 0; i < 3; i++) await t.db.query(`select public.check_practice_answer($1, $2, $3)`, [s.attemptModuleId, s.questions[i].id, picks[i]]);
      await t.db.query(`select public.finish_practice($1)`, [id]);
    }
    const open = (await t.one<{ id: string }>(`select public.start_topic_practice($1, 'all', 4, 1, 'end', null, 'open') id`, [topic])).id;
    const os = (await t.one<{ s: P }>(`select public.get_practice_state($1) s`, [open])).s;
    await t.db.query(`select public.save_practice_response($1, $2, 'A', false, '{}')`, [os.attemptModuleId, os.questions[0].id]);
    // S2: a full test finished with one right answer, and a practice thrown away (must not count).
    await t.actAs(S2);
    const test = (await t.one<{ id: string }>(`select public.start_test_part($1, 'full', null) id`, [full])).id;
    for (let m = 0; m < 2; m++) {
      const st = (await t.one<{ s: { module: { attemptModuleId: string }; questions: { id: string }[] } }>(`select public.get_test_state($1) s`, [test])).s;
      if (m === 0) await t.db.query(`select public.save_response($1, $2, 'A', false, '{}', 5)`, [st.module.attemptModuleId, st.questions[0].id]);
      await t.db.query(`select public.finish_module($1)`, [st.module.attemptModuleId]);
    }
    const gone = (await t.one<{ id: string }>(`select public.start_topic_practice($1, 'all', 1, 2, 'each', null, 'gone') id`, [topic])).id;
    const gs = (await t.one<{ s: P }>(`select public.get_practice_state($1) s`, [gone])).s;
    await t.db.query(`select public.check_practice_answer($1, $2, 'A')`, [gs.attemptModuleId, gs.questions[0].id]);
    await t.db.query(`select public.abandon_test($1)`, [gone]);

    await t.db.exec(`reset role;`);
    for (const subject of ["english", "math"]) {
      const before = (await t.db.query(OLD, [subject])).rows;
      const now = (await t.db.query(`select id, correct, seconds, answered, best_score from private.subject_standings($1) order by id`, [subject])).rows;
      expect(now).toEqual(before);
    }
    const english = (await t.db.query<{ id: string; correct: number; answered: number; best_score: number | null }>(
      `select id, correct, answered, best_score from private.subject_standings('english') order by id`,
    )).rows;
    // S1: questions 1, 2 and 3 were each right at least once, question 4 is not checked yet; 7 answers given.
    expect(english.find((r) => r.id === S1)).toMatchObject({ correct: 3, answered: 7, best_score: null });
    // S2: one right answer in the test, a score from it; the thrown-away practice adds nothing.
    expect(english.find((r) => r.id === S2)).toMatchObject({ correct: 1, answered: 1 });
    expect(english.find((r) => r.id === S2)?.best_score).toBeGreaterThanOrEqual(200);
  });
});
