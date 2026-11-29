import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

const ADMIN = "aaaaaaaa-0000-4000-8000-0000000000e1";
const STUDENT = "bbbbbbbb-0000-4000-8000-0000000000e2";
let t: Awaited<ReturnType<typeof freshDatabase>>;
let topic: string;

type PState = { attemptModuleId: string; status: string; questions: { id: string }[] };

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  await t.addUser(STUDENT);
  await t.actAs(ADMIN);
  const skill = (await t.one<{ id: number }>(`select id from public.skills where slug = 'english-transitions'`)).id;
  topic = (await t.one<{ id: string }>(`select public.admin_create_set('topic', 'Transitions', 'english', $1, null) id`, [skill])).id;
  const mod = (await t.one<{ id: string }>(`select id from public.modules where set_id = $1`, [topic])).id;
  const items = [1, 2].map((n) => ({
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
  await t.db.query(`update public.questions set status = 'published'`);
  await t.db.query(`update public.question_sets set published = true`);
});

/**
 * A practice has its own way to finish (finish_practice). Found 30 Nov 2026: the full-test functions
 * also accepted a practice, closed it as if it were a test and wrote a 200–800 score (500) on it.
 * Nothing showed that score, but a practice must never carry one.
 */
describe("the full-test functions refuse a practice", () => {
  it("finish_module and get_test_state turn a practice away and leave it running, without a score", async () => {
    await t.actAs(STUDENT);
    const attempt = (await t.one<{ id: string }>(`select public.start_topic_practice($1, 'all', 1, 2, 'end', null, 'mine') id`, [topic])).id;
    const state = (await t.one<{ s: PState }>(`select public.get_practice_state($1) s`, [attempt])).s;

    await expect(t.db.query(`select public.finish_module($1)`, [state.attemptModuleId])).rejects.toThrow(/isn’t a test/);
    await expect(t.db.query(`select public.get_test_state($1)`, [attempt])).rejects.toThrow(/isn’t yours/);

    const row = await t.one<{ status: string; scaled_score: number | null }>(`select status, scaled_score from public.attempts where id = $1`, [attempt]);
    expect(row).toEqual({ status: "in_progress", scaled_score: null });
  });

  it("a practice still finishes its own way, graded and without a 200–800 score", async () => {
    await t.actAs(STUDENT);
    const attempt = (await t.one<{ id: string }>(`select id from public.attempts where status = 'in_progress' limit 1`)).id;
    const state = (await t.one<{ s: PState }>(`select public.get_practice_state($1) s`, [attempt])).s;
    await t.db.query(`select public.save_practice_response($1, $2, 'A', false, '{}')`, [state.attemptModuleId, state.questions[0].id]);
    await t.db.query(`select public.finish_practice($1)`, [attempt]);
    const row = await t.one<{ status: string; raw_correct: number; scaled_score: number | null }>(
      `select status, raw_correct, scaled_score from public.attempts where id = $1`,
      [attempt],
    );
    expect(row).toEqual({ status: "completed", raw_correct: 1, scaled_score: null });
  });
});
