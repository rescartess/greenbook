import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

const ADMIN = "aaaaaaaa-0000-4000-8000-0000000000d1";
const S1 = "bbbbbbbb-0000-4000-8000-0000000000d2";
const S2 = "bbbbbbbb-0000-4000-8000-0000000000d3";
const S3 = "bbbbbbbb-0000-4000-8000-0000000000d4";
let t: Awaited<ReturnType<typeof freshDatabase>>;

type Row = { id: string; rank: number; name: string; correct: number; seconds: number; me: boolean; email?: string };
type Board = { students: number; rows: Row[] };

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  await t.addUser(S1);
  await t.addUser(S2);
  await t.addUser(S3);
  await t.actAs(ADMIN);
  const topic = (await t.one<{ id: string }>(`select id from public.question_sets where kind = 'topic' and title = 'Inferences' and collection = 'books'`)).id;
  const mod = (await t.one<{ id: string }>(`select id from public.modules where set_id = $1`, [topic])).id;
  const items = Array.from({ length: 2 }, (_, i) => ({
    prompt: `L${i}`,
    choices: [
      { id: "A", text: "a" },
      { id: "B", text: "b" },
    ],
    answer: "A",
    difficulty: "easy",
  }));
  await t.db.query(`select public.admin_add_questions($1, $2)`, [mod, JSON.stringify(items)]);
  await t.db.query(`update public.questions set status = 'published' where prompt like 'L%'`);
  await t.db.query(`update public.question_sets set published = true where id = $1`, [topic]);

  // S1: 10 minutes, both questions right (2 correct).
  // S2: 40 minutes, one right and one wrong, then the same practice again, the same one right
  //     (still 1 correct: a question counts once).
  // S3: nothing.
  const practice = async (who: string, minutes: number, answers: string[]) => {
    await t.actAs(who);
    const id = (await t.one<{ id: string }>(`select public.start_topic_practice($1, 'easy', 1, 2, 'end', null, 'P') id`, [topic])).id;
    const am = await t.one<{ id: string; q: string[] }>(`select id, question_ids q from public.attempt_modules where attempt_id = $1`, [id]);
    for (const [i, a] of answers.entries()) await t.db.query(`select public.save_practice_response($1, $2, $3, false, '{}')`, [am.id, am.q[i], a]);
    await t.db.query(`select public.finish_practice($1)`, [id]);
    await t.actAsOwner();
    await t.db.query(`update public.attempts set started_at = finished_at - make_interval(mins => $2) where id = $1`, [id, minutes]);
  };
  await practice(S1, 10, ["A", "A"]);
  await practice(S2, 20, ["A", "B"]);
  await practice(S2, 20, ["A", "B"]);
  await t.actAsOwner();
  await t.db.query(`update public.profiles set display_name = 'Aziza', bio = 'Faster than light.' where id = $1`, [S2]);
});

const board = async () => (await t.one<{ b: Board }>(`select public.list_leaderboard('english') b`)).b;

describe("leaderboard", () => {
  it("ranks students by questions answered correctly in the subject, without emails (an owner with no answers isn't listed)", async () => {
    await t.actAs(S3);
    const b = await board();
    expect(b.students).toBe(3);
    // S1 is first with 2 correct, even though S2 practiced four times as long.
    expect(b.rows.map((r) => r.id)).toEqual([S1, S2, S3]);
    expect(b.rows[0]).toMatchObject({ rank: 1, correct: 2, seconds: 10 * 60, me: false });
    expect(b.rows[1]).toMatchObject({ rank: 2, name: "Aziza", correct: 1, seconds: 40 * 60 });
    expect(b.rows[2]).toMatchObject({ rank: 3, correct: 0, me: true });
    expect(b.rows[1].name).not.toContain("@");
    expect(b.rows[2].me).toBe(true);
    expect(JSON.stringify(b)).not.toContain("@");
    expect(b.rows.some((r) => r.id === ADMIN)).toBe(false);
  });

  it("always includes the caller, even below the limit", async () => {
    await t.actAs(S3);
    const b = (await t.one<{ b: Board }>(`select public.list_leaderboard('english', 1) b`)).b;
    expect(b.rows.map((r) => r.id)).toEqual([S1, S3]);
  });

  it("ranks Math separately: only students with Math answers are listed, English time doesn't count", async () => {
    await t.actAs(S3);
    const b = (await t.one<{ b: Board }>(`select public.list_leaderboard('math') b`)).b;
    // Nobody has answered Math yet: the board holds only the caller (migration 0032).
    expect(b.students).toBe(1);
    expect(b.rows).toHaveLength(1);
    expect(b.rows[0]).toMatchObject({ id: S3, rank: 1, correct: 0, seconds: 0, me: true });
    await t.actAs(S2);
    const b2 = (await t.one<{ b: Board }>(`select public.list_leaderboard('math') b`)).b;
    expect(b2.rows.map((r) => r.id)).toEqual([S2]);
    expect(b2.rows[0]).toMatchObject({ seconds: 0, answered: 0 });
  });

  it("lists only students who answered in the subject, plus the caller", async () => {
    await t.actAs(S1);
    const b = await board();
    // S3 has no English answers, so S1 sees only S1 and S2.
    expect(b.students).toBe(2);
    expect(b.rows.map((r) => r.id)).toEqual([S1, S2]);
    await t.actAsOwner();
    await t.addUser("bbbbbbbb-0000-4000-8000-0000000000d5");
    await t.actAs(S1);
    // A new student with no English answers is not listed for others either.
    expect((await board()).students).toBe(2);
  });

  it("opens a student's public profile, and marks the owner's", async () => {
    await t.actAs(S1);
    const p = (await t.one<{ p: Record<string, unknown> }>(`select public.get_student_profile($1, 'english') p`, [S2])).p;
    expect(p).toMatchObject({ name: "Aziza", bio: "Faster than light.", rank: 2, correct: 1, students: 2, answered: 4, me: false });
    expect(p).not.toHaveProperty("email");
    expect(p).not.toHaveProperty("role");
    expect(p).toMatchObject({ owner: false, frame: null, nameTag: null, background: null });
    // Since 0043 the owner has a profile like everyone else, marked as the owner.
    const admin = (await t.one<{ p: Record<string, unknown> }>(`select public.get_student_profile($1, 'english') p`, [ADMIN])).p;
    expect(admin).toMatchObject({ owner: true, me: false });
    expect(admin).not.toHaveProperty("email");
  });
});
