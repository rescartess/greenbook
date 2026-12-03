import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

// Migration 0040: a student's own counts as functions. 0041: only the admin reads the questions table.
// 0042: a practice holds 250 questions, an account opens 400 in 24 hours and starts 15 times an hour.
const ADMIN = "aaaaaaaa-0000-4000-8000-0000000004a1";
const S1 = "d1000000-0000-4000-8000-0000000004a2";
const S2 = "d2000000-0000-4000-8000-0000000004a3";
const S3 = "d3000000-0000-4000-8000-0000000004a4";
const S4 = "d4000000-0000-4000-8000-0000000004a5";
const TOPIC_SIZE = 300;
let t: Awaited<ReturnType<typeof freshDatabase>>;
let topic: string;
let fullTest: string;

type PState = { attemptModuleId: string; questions: { id: string; prompt: string }[] };
type TState = { status: string; module: { attemptModuleId: string; number: number }; questions: { id: string }[] };

const start = async (from: number, count: number, mode: "each" | "end" = "end") =>
  (await t.one<{ id: string }>(`select public.start_topic_practice($1, 'all', $2, $3, $4, null) id`, [topic, from, count, mode])).id;
const pstate = async (attempt: string) => (await t.one<{ s: PState }>(`select public.get_practice_state($1) s`, [attempt])).s;
/** Moves everything a student did so far back in time. */
const age = async (user: string, by: string) => {
  await t.actAsOwner();
  await t.db.query(`update public.attempt_modules set started_at = started_at - $2::interval where attempt_id in (select id from public.attempts where user_id = $1)`, [user, by]);
  await t.db.query(`update public.attempts set started_at = started_at - $2::interval where user_id = $1`, [user, by]);
};
const openedToday = async (user: string) => {
  await t.actAsOwner();
  return (await t.one<{ n: number }>(
    `select coalesce(sum(cardinality(am.question_ids)), 0)::int n from public.attempts a join public.attempt_modules am on am.attempt_id = a.id
     where a.user_id = $1 and am.started_at > now() - interval '24 hours'`,
    [user],
  )).n;
};

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  for (const s of [S1, S2, S3, S4]) await t.addUser(s);
  await t.actAs(ADMIN);
  topic = (await t.one<{ id: string }>(`select id from public.question_sets where kind = 'topic' and title = 'Boundaries' and collection = 'books'`)).id;
  const mod = (await t.one<{ id: string }>(`select id from public.modules where set_id = $1`, [topic])).id;
  const item = (prompt: string) => ({ prompt, choices: [{ id: "A", text: "a" }, { id: "B", text: "b" }], answer: "A", difficulty: "easy" });
  await t.db.query(`select public.admin_add_questions($1, $2)`, [mod, JSON.stringify(Array.from({ length: TOPIC_SIZE }, (_, i) => item(`L${i + 1}`)))]);

  fullTest = (await t.one<{ id: string }>(`select public.admin_create_test('Limits test', 'english', 32) id`)).id;
  const mods = (await t.db.query<{ id: string; module_number: number; tier: string }>(`select id, module_number, tier from public.modules where set_id = $1`, [fullTest])).rows;
  for (const m of mods) {
    await t.db.query(`select public.admin_add_questions($1, $2)`, [m.id, JSON.stringify([item(`T-${m.module_number}-${m.tier}-1`), item(`T-${m.module_number}-${m.tier}-2`)])]);
  }
  await t.actAsOwner();
  await t.db.query(`update public.questions set status = 'published'`);
  // Topic questions carry the topic's skill, like imported ones do.
  await t.db.query(`update public.questions set skill_id = (select skill_id from public.question_sets where id = $1) where prompt like 'L%'`, [topic]);
  await t.db.query(`update public.question_sets set published = true where id in ($1, $2)`, [topic, fullTest]);
}, 60_000);

describe("the questions table is for the admin only (0041)", () => {
  it("gives a student nothing from the table, by any filter", async () => {
    await t.actAs(S1);
    expect((await t.one<{ n: number }>(`select count(*)::int n from public.questions`)).n).toBe(0);
    expect((await t.one<{ n: number }>(`select count(*)::int n from public.questions where status = 'published' and prompt like 'L%'`)).n).toBe(0);
    expect((await t.one<{ n: number }>(`select count(*)::int n from public.question_answers`)).n).toBe(0);
    // A join from the student's own rows can't pull the wording either.
    const attempt = await start(1, 5, "each");
    const s = await pstate(attempt);
    await t.db.query(`select public.check_practice_answer($1, $2, 'B')`, [s.attemptModuleId, s.questions[0].id]);
    const joined = await t.db.query(`select q.prompt from public.question_progress p join public.questions q on q.id = p.question_id`);
    expect(joined.rows).toEqual([]);
  });

  it("still gives the student their questions through a practice", async () => {
    await t.actAs(S1);
    const s = await pstate(await start(1, 5, "each"));
    expect(s.questions.map((q) => q.prompt)).toHaveLength(5);
    expect(s.questions.every((q) => q.prompt.startsWith("L"))).toBe(true);
  });

  it("lets the admin read everything", async () => {
    await t.actAs(ADMIN);
    expect((await t.one<{ n: number }>(`select count(*)::int n from public.questions`)).n).toBe(TOPIC_SIZE + 6);
  });
});

describe("a student's own counts (0040)", () => {
  it("counts mistakes per subject and accuracy per area, for the caller only", async () => {
    // S1 answered one question wrong above. One more wrong and two right:
    await t.actAs(S1);
    const s = await pstate(await start(11, 3, "each"));
    await t.db.query(`select public.check_practice_answer($1, $2, 'B')`, [s.attemptModuleId, s.questions[0].id]);
    await t.db.query(`select public.check_practice_answer($1, $2, 'A')`, [s.attemptModuleId, s.questions[1].id]);
    await t.db.query(`select public.check_practice_answer($1, $2, 'A')`, [s.attemptModuleId, s.questions[2].id]);

    expect((await t.one<{ c: unknown }>(`select public.get_my_mistake_counts() c`)).c).toEqual({ english: 2, math: 0 });
    const areas = (await t.one<{ a: { area: string; right: number; total: number }[] }>(`select public.get_my_area_accuracy('english') a`)).a;
    expect(areas).toEqual([{ area: "Standard English Conventions", right: 2, total: 4 }]);
    expect((await t.one<{ a: unknown[] }>(`select public.get_my_area_accuracy('math') a`)).a).toEqual([]);

    await t.actAs(S2);
    expect((await t.one<{ c: unknown }>(`select public.get_my_mistake_counts() c`)).c).toEqual({ english: 0, math: 0 });
    expect((await t.one<{ a: unknown[] }>(`select public.get_my_area_accuracy('english') a`)).a).toEqual([]);
  });
});

describe("limits (0042)", () => {
  it("keeps a practice to 250 questions", async () => {
    await t.actAs(S2);
    await expect(start(1, 251)).rejects.toThrow(/between 1 and 250/);
    await start(1, 250);
    expect(await openedToday(S2)).toBe(250);
  });

  it("stops at 400 questions in 24 hours and says how many are left", async () => {
    await t.actAs(S2);
    await expect(start(1, 151)).rejects.toThrow(/You have 150 questions left today \(400 a day\)\. Pick fewer/);
    await start(1, 140);
    // A full test opens 2 questions per module here; with 10 left it starts, with 1 left it doesn't.
    await start(1, 9);
    expect(await openedToday(S2)).toBe(399);
    await t.actAs(S2);
    await expect(t.one(`select public.start_test_part($1, 'full', null) id`, [fullTest])).rejects.toThrow(/You have 1 questions left today \(400 a day\), and this needs more/);
    await start(1, 1);
    await expect(start(1, 1)).rejects.toThrow(/That’s 400 questions in a day/);
    // A refused start leaves nothing behind.
    expect(await openedToday(S2)).toBe(400);
    await t.actAsOwner();
    expect((await t.one<{ n: number }>(`select count(*)::int n from public.attempts where user_id = $1`, [S2])).n).toBe(4);
  });

  it("opens again as the day moves on", async () => {
    await age(S2, "25 hours");
    await t.actAs(S2);
    await start(1, 250);
  });

  it("never stops module 2 of a test that is already running", async () => {
    await t.actAs(S3);
    await start(1, 250);
    await start(1, 148);
    const attempt = (await t.one<{ id: string }>(`select public.start_test_part($1, 'full', null) id`, [fullTest])).id; // 398 + 2 = 400
    const first = (await t.one<{ s: TState }>(`select public.get_test_state($1) s`, [attempt])).s;
    expect(first.module.number).toBe(1);
    await t.db.query(`select public.finish_module($1)`, [first.module.attemptModuleId]);
    const second = (await t.one<{ s: TState }>(`select public.get_test_state($1) s`, [attempt])).s;
    expect(second.module.number).toBe(2);
    expect(second.questions).toHaveLength(2);
    expect(await openedToday(S3)).toBe(402);
  });

  it("refuses a whole set over 250 questions, whichever function starts it", async () => {
    await t.actAs(S4); // someone with no practice open in this topic (start_practice would continue it)
    await expect(t.one(`select public.start_practice($1) id`, [topic])).rejects.toThrow(/A practice holds up to 250 questions/);
  });

  it("doesn't limit the admin", async () => {
    await t.actAs(ADMIN);
    for (let i = 0; i < 3; i++) await start(1, 250);
    expect(await openedToday(ADMIN)).toBe(750);
  });
});
