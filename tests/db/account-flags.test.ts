import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

// Migration 0039: accounts that may be copying questions are flagged for the admin.
// (0042 added the limits and moved the day flag to the daily limit of 400.)
const ADMIN = "aaaaaaaa-0000-4000-8000-0000000003a1";
const QUIET = "c1000000-0000-4000-8000-0000000003a2"; // studies like a normal student
const BULK = "c2000000-0000-4000-8000-0000000003a3"; // opens as much as the site allows
const RAPID = "c3000000-0000-4000-8000-0000000003a4"; // starts practice after practice
const BLANK = "c4000000-0000-4000-8000-0000000003a5"; // finishes empty to see the answers
const SLOW = "c5000000-0000-4000-8000-0000000003a6"; // spreads it over a week
const TOPIC_SIZE = 300;
let t: Awaited<ReturnType<typeof freshDatabase>>;
let topic: string;

type Reason = { rule: string; amount: number };
type Row = {
  userId: string;
  name: string;
  email: string;
  open: boolean;
  checkedAt: string | null;
  reasons: Reason[];
  openedDay: number;
  openedWeek: number;
  answeredDay: number;
  answeredWeek: number;
};
type Flags = { open: number; rows: Row[] };

const start = async (from: number, count: number, mode: "each" | "end" = "end") =>
  (await t.one<{ id: string }>(`select public.start_topic_practice($1, 'all', $2, $3, $4, null) id`, [topic, from, count, mode])).id;
const flagsOf = async (user: string) => {
  await t.actAsOwner();
  return (await t.db.query<Reason & { open: boolean }>(
    `select rule, amount, checked_at is null as open from private.account_flags where user_id = $1 order by id`,
    [user],
  )).rows;
};
const listFlags = async () => {
  await t.actAs(ADMIN);
  return (await t.one<{ f: Flags }>(`select public.admin_list_flags() f`)).f;
};
const countFlags = async () => {
  await t.actAs(ADMIN);
  return (await t.one<{ n: number }>(`select public.admin_count_flags() n`)).n;
};
/** Moves everything a student did so far back in time, as if it happened earlier. */
const age = async (user: string, by: string) => {
  await t.actAsOwner();
  await t.db.query(`update public.attempt_modules set started_at = started_at - $2::interval where attempt_id in (select id from public.attempts where user_id = $1)`, [user, by]);
  await t.db.query(`update public.attempts set started_at = started_at - $2::interval, finished_at = finished_at - $2::interval where user_id = $1`, [user, by]);
};

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  for (const s of [QUIET, BULK, RAPID, BLANK, SLOW]) await t.addUser(s);
  await t.actAs(ADMIN);
  topic = (await t.one<{ id: string }>(`select id from public.question_sets where kind = 'topic' and title = 'Boundaries' and collection = 'books'`)).id;
  const mod = (await t.one<{ id: string }>(`select id from public.modules where set_id = $1`, [topic])).id;
  const items = Array.from({ length: TOPIC_SIZE }, (_, i) => ({
    prompt: `F${i + 1}`,
    choices: [{ id: "A", text: "a" }, { id: "B", text: "b" }],
    answer: "A",
    difficulty: "easy",
  }));
  await t.db.query(`select public.admin_add_questions($1, $2)`, [mod, JSON.stringify(items)]);
  await t.actAsOwner();
  await t.db.query(`update public.questions set status = 'published' where prompt like 'F%'`);
  await t.db.query(`update public.question_sets set published = true where id = $1`, [topic]);
}, 60_000);

describe("account flags (0039)", () => {
  it("leaves a normal student alone", async () => {
    await t.actAs(QUIET);
    for (let i = 0; i < 4; i++) {
      const attempt = await start(1 + i * 25, 25, "each");
      const s = (await t.one<{ s: { attemptModuleId: string; questions: { id: string }[] } }>(`select public.get_practice_state($1) s`, [attempt])).s;
      for (const q of s.questions.slice(0, 20)) await t.db.query(`select public.check_practice_answer($1, $2, 'A')`, [s.attemptModuleId, q.id]);
      await t.db.query(`select public.finish_practice($1)`, [attempt]);
    }
    expect(await flagsOf(QUIET)).toEqual([]);
    expect(await countFlags()).toBe(0);
  });

  it("flags an account that uses the whole day's 400 questions (0042), once", async () => {
    await t.actAs(BULK);
    await start(1, 250);
    await start(1, 149);
    expect(await flagsOf(BULK)).toEqual([]); // 399: one short
    await t.actAs(BULK);
    await start(1, 1);
    expect(await flagsOf(BULK)).toEqual([{ rule: "opened_day", amount: 400, open: true }]);
    // More is refused by the daily limit, and the flag stays one line.
    await t.actAs(BULK);
    await expect(start(1, 1)).rejects.toThrow(/400 questions in a day/);
    expect(await flagsOf(BULK)).toEqual([{ rule: "opened_day", amount: 400, open: true }]);
    expect(await countFlags()).toBe(1);
  });

  it("shows the admin who was flagged, why, and what they did lately", async () => {
    const f = await listFlags();
    expect(f.open).toBe(1);
    expect(f.rows).toHaveLength(1);
    expect(f.rows[0]).toMatchObject({
      userId: BULK,
      email: "c2000000@test.local",
      open: true,
      checkedAt: null,
      reasons: [{ rule: "opened_day", amount: 400 }],
      openedDay: 400,
      openedWeek: 400,
      answeredDay: 0,
      answeredWeek: 0,
    });
  });

  it("keeps flags away from students", async () => {
    await t.actAs(BULK);
    await expect(t.one(`select public.admin_list_flags()`)).rejects.toThrow(/Only admins/);
    await expect(t.one(`select public.admin_count_flags()`)).rejects.toThrow(/Only admins/);
    await expect(t.one(`select public.admin_check_flags($1)`, [BULK])).rejects.toThrow(/Only admins/);
    await expect(t.db.query(`select * from private.account_flags`)).rejects.toThrow(/permission denied/);
    await expect(t.db.query(`select private.review_account($1)`, [QUIET])).rejects.toThrow(/permission denied/);
    await expect(t.db.query(`select private.raise_flag($1, 'opened_day', 1)`, [QUIET])).rejects.toThrow(/permission denied/);
  });

  it("stops counting what the admin already checked", async () => {
    await t.actAs(ADMIN);
    expect((await t.one<{ n: number }>(`select public.admin_check_flags($1) n`, [BULK])).n).toBe(1);
    expect(await countFlags()).toBe(0);
    const f = await listFlags();
    expect(f.open).toBe(0);
    expect(f.rows[0]).toMatchObject({ userId: BULK, open: false });
    expect(f.rows[0].checkedAt).not.toBeNull();

    // The 400 from before the check no longer count: looking again doesn't bring the flag back.
    await t.actAsOwner();
    await t.db.query(`select private.review_account($1)`, [BULK]);
    expect((await flagsOf(BULK)).filter((x) => x.open)).toEqual([]);
    // A day later the student fills the limit again: flagged again.
    await age(BULK, "25 hours");
    await t.actAs(BULK);
    await start(1, 250);
    await start(1, 150);
    expect((await flagsOf(BULK)).filter((x) => x.open)).toEqual([{ rule: "opened_day", amount: 400, open: true }]);
  });

  it("flags 12 starts in one hour", async () => {
    await t.actAs(RAPID);
    for (let i = 0; i < 11; i++) await start(1, 1);
    expect(await flagsOf(RAPID)).toEqual([]);
    await t.actAs(RAPID);
    await start(1, 1);
    expect(await flagsOf(RAPID)).toEqual([{ rule: "rapid_starts", amount: 12, open: true }]);
  });

  it("flags finishing empty three times in a day, but not a practice that was worked on", async () => {
    await t.actAs(BLANK);
    const worked = await start(1, 20, "each");
    const s = (await t.one<{ s: { attemptModuleId: string; questions: { id: string }[] } }>(`select public.get_practice_state($1) s`, [worked])).s;
    for (const q of s.questions.slice(0, 5)) await t.db.query(`select public.check_practice_answer($1, $2, 'B')`, [s.attemptModuleId, q.id]);
    await t.db.query(`select public.finish_practice($1)`, [worked]);
    for (let i = 0; i < 2; i++) await t.db.query(`select public.finish_practice($1)`, [await start(1, 30)]);
    // Fewer than 10 questions is too small to matter.
    await t.db.query(`select public.finish_practice($1)`, [await start(1, 9)]);
    expect(await flagsOf(BLANK)).toEqual([]);

    await t.actAs(BLANK);
    const third = await start(1, 30);
    await t.db.query(`select public.finish_practice($1)`, [third]);
    expect(await flagsOf(BLANK)).toEqual([{ rule: "blank_finishes", amount: 90, open: true }]);

    // "Delete this attempt" doesn't hide it: a fourth one still adds up.
    await t.actAs(BLANK);
    await t.db.query(`select public.remove_attempt($1)`, [third]);
    await t.db.query(`select public.finish_practice($1)`, [await start(1, 30)]);
    expect(await flagsOf(BLANK)).toEqual([{ rule: "blank_finishes", amount: 120, open: true }]);
  });

  it("flags 1,500 questions in 7 days even when no single day reaches the limit", async () => {
    // Four days of 375 questions each, every day pushed 25 hours into the past.
    for (let day = 0; day < 3; day++) {
      await t.actAs(SLOW);
      await start(1, 250);
      await start(1, 125);
      await age(SLOW, "25 hours");
    }
    await t.actAs(SLOW);
    await start(1, 250);
    await start(1, 124);
    expect(await flagsOf(SLOW)).toEqual([]); // 1,499 in the week, 374 in the last day
    await t.actAs(SLOW);
    await start(1, 1);
    expect(await flagsOf(SLOW)).toEqual([{ rule: "opened_week", amount: 1500, open: true }]);
  });

  it("never flags the admin, and one click checks every flag of a student", async () => {
    await t.actAs(ADMIN);
    for (let i = 0; i < 3; i++) await start(1, 250); // 750: admins have no daily limit either
    expect(await flagsOf(ADMIN)).toEqual([]);

    expect(await countFlags()).toBe(4); // BULK (again), RAPID, BLANK, SLOW
    const f = await listFlags();
    expect(f.rows.filter((r) => r.open).map((r) => r.userId).sort()).toEqual([BULK, RAPID, BLANK, SLOW].sort());
    // BULK shows twice: the open flag first, and the one checked earlier in the history below.
    expect(f.rows.filter((r) => r.userId === BULK).map((r) => r.open)).toEqual([true, false]);
    expect(f.rows.findIndex((r) => !r.open)).toBe(4);
  });

  it("forgets a student's flags when the account is deleted", async () => {
    await t.actAs(RAPID);
    await t.db.query(`select public.delete_my_account()`);
    expect(await flagsOf(RAPID)).toEqual([]);
    expect(await countFlags()).toBe(3);
  });
});
