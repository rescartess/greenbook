import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

/**
 * Migration 0048: the rankings are kept in private.standings and counted again by a job, instead of on every
 * visit. The caller's own numbers are always counted on the spot, and an old table is never trusted.
 */
const ADMIN = "aaaaaaaa-0000-4000-8000-0000000000e1";
const S1 = "bbbbbbbb-0000-4000-8000-0000000000e2";
const S2 = "bbbbbbbb-0000-4000-8000-0000000000e3";
const S3 = "bbbbbbbb-0000-4000-8000-0000000000e4";
let t: Awaited<ReturnType<typeof freshDatabase>>;
let topic: string;

type Row = { id: string; rank: number; correct: number; seconds: number; answered: number; me: boolean };
type Board = { students: number; rows: Row[] };
type Standing = { id: string; correct: number; seconds: number; answered: number; best_score: number | null };

const practice = async (who: string, minutes: number, answers: string[]) => {
  await t.actAs(who);
  const id = (await t.one<{ id: string }>(`select public.start_topic_practice($1, 'easy', 1, 3, 'end', null, 'P') id`, [topic])).id;
  const am = await t.one<{ id: string; q: string[] }>(`select id, question_ids q from public.attempt_modules where attempt_id = $1`, [id]);
  for (const [i, a] of answers.entries()) await t.db.query(`select public.save_practice_response($1, $2, $3, false, '{}')`, [am.id, am.q[i], a]);
  await t.db.query(`select public.finish_practice($1)`, [id]);
  await t.actAsOwner();
  await t.db.query(`update public.attempts set started_at = finished_at - make_interval(mins => $2) where id = $1`, [id, minutes]);
};
const board = async (who: string) => {
  await t.actAs(who);
  return (await t.one<{ b: Board }>(`select public.list_leaderboard('english') b`)).b;
};
const refresh = async () => {
  await t.actAsOwner();
  await t.db.query(`select private.refresh_standings()`);
};
const counted = async () => {
  await t.actAsOwner();
  return (await t.db.query<Standing>(`select id, correct, seconds, answered, best_score from private.count_standings('english') order by id`)).rows;
};
const kept = async () => {
  await t.actAsOwner();
  return (await t.db.query<Standing>(`select user_id id, correct, seconds, answered, best_score from private.standings where subject = 'english' order by user_id`)).rows;
};

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  await t.addUser(S1);
  await t.addUser(S2);
  await t.addUser(S3);
  await t.actAs(ADMIN);
  topic = (await t.one<{ id: string }>(`select id from public.question_sets where kind = 'topic' and title = 'Inferences' and collection = 'books'`)).id;
  const mod = (await t.one<{ id: string }>(`select id from public.modules where set_id = $1`, [topic])).id;
  const items = Array.from({ length: 3 }, (_, i) => ({
    prompt: `K${i}`,
    choices: [
      { id: "A", text: "a" },
      { id: "B", text: "b" },
    ],
    answer: "A",
    difficulty: "easy",
  }));
  await t.db.query(`select public.admin_add_questions($1, $2)`, [mod, JSON.stringify(items)]);
  await t.db.query(`update public.questions set status = 'published' where prompt like 'K%'`);
  await t.db.query(`update public.question_sets set published = true where id = $1`, [topic]);
  await practice(S1, 10, ["A", "A", "B"]);
  await practice(S2, 30, ["A", "B", "B"]);
});

describe("rankings kept in a table (0048)", () => {
  it("a table that was never filled or is old isn't used: everyone is counted on the spot", async () => {
    await t.actAsOwner();
    await t.db.exec(`delete from private.standings; delete from private.standings_refreshed;`);
    expect((await t.one<{ f: boolean }>(`select private.standings_fresh('english') f`)).f).toBe(false);
    const b = await board(S3);
    expect(b.rows.map((r) => [r.id, r.correct])).toEqual([[S1, 2], [S2, 1], [S3, 0]]);

    await refresh();
    await t.db.query(`update private.standings_refreshed set at = now() - interval '6 minutes'`);
    expect((await t.one<{ f: boolean }>(`select private.standings_fresh('english') f`)).f).toBe(false);
    // Wrong numbers in the old table must not show.
    await t.db.query(`update private.standings set correct = 99 where user_id = $1`, [S2]);
    expect((await board(S3)).rows.map((r) => [r.id, r.correct])).toEqual([[S1, 2], [S2, 1], [S3, 0]]);
  });

  it("the job writes exactly what counting on the spot gives, for every account", async () => {
    await refresh();
    expect(await kept()).toEqual(await counted());
    expect((await kept()).length).toBe(4);
    expect((await t.one<{ f: boolean }>(`select private.standings_fresh('english') f`)).f).toBe(true);
    expect((await t.one<{ f: boolean }>(`select private.standings_fresh('math') f`)).f).toBe(true);
  });

  it("counting one person gives that person's row of the full count", async () => {
    const all = await counted();
    for (const who of [ADMIN, S1, S2, S3]) {
      const one = (await t.db.query<Standing>(`select id, correct, seconds, answered, best_score from private.count_standings('english', $1)`, [who])).rows;
      expect(one).toEqual(all.filter((r) => r.id === who));
    }
  });

  it("with a fresh table the leaderboard, banner and profile give the same answers as counting on the spot", async () => {
    await refresh();
    const fresh = { board: await board(S3), banner: (await t.one<{ b: unknown }>(`select public.get_my_banner('english') b`)).b, profile: (await t.one<{ b: unknown }>(`select public.get_student_profile($1, 'english') b`, [S1])).b };
    await t.actAsOwner();
    await t.db.query(`update private.standings_refreshed set at = now() - interval '1 hour'`);
    const live = { board: await board(S3), banner: (await t.one<{ b: unknown }>(`select public.get_my_banner('english') b`)).b, profile: (await t.one<{ b: unknown }>(`select public.get_student_profile($1, 'english') b`, [S1])).b };
    expect(fresh).toEqual(live);
    expect(fresh.board.rows.map((r) => [r.id, r.rank, r.correct, r.seconds, r.me])).toEqual([
      [S1, 1, 2, 600, false],
      [S2, 2, 1, 1800, false],
      [S3, 3, 0, 0, true],
    ]);
  });

  it("a student's own numbers are never behind; other students' wait for the job", async () => {
    await refresh();
    // S3 answers three right after the job ran.
    await practice(S3, 5, ["A", "A", "A"]);
    const mine = await board(S3);
    expect(mine.rows.map((r) => [r.id, r.rank, r.correct])).toEqual([[S3, 1, 3], [S1, 2, 2], [S2, 3, 1]]);
    await t.actAs(S3);
    expect((await t.one<{ b: { correct: number; rank: number; seconds: number } }>(`select public.get_my_banner('english') b`)).b).toMatchObject({ correct: 3, rank: 1, seconds: 300 });
    // S1 still sees S3 as the table has them (S3 had no answers then, so S3 isn't listed yet).
    expect((await board(S1)).rows.map((r) => [r.id, r.rank, r.correct])).toEqual([[S1, 1, 2], [S2, 2, 1]]);
    // After the job, everyone sees it.
    await refresh();
    expect((await board(S1)).rows.map((r) => [r.id, r.rank, r.correct])).toEqual([[S3, 1, 3], [S1, 2, 2], [S2, 3, 1]]);
  });

  it("each person is listed once, also the caller", async () => {
    await refresh();
    for (const who of [S1, S2, S3]) {
      const ids = (await board(who)).rows.map((r) => r.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("ties share a rank, as before", async () => {
    await practice(S2, 1, ["B", "A", "B"]); // S2 now has 2 different questions right, like S1
    await refresh();
    const b = await board(S1);
    expect(b.rows.map((r) => [r.id, r.rank])).toEqual([[S3, 1], [S2, 2], [S1, 2]]);
  });

  it("a deleted account leaves the table, and students can't read or refresh it", async () => {
    await t.actAs(S1);
    await expect(t.db.query(`select * from private.standings`)).rejects.toThrow();
    await expect(t.db.query(`select private.refresh_standings()`)).rejects.toThrow();
    await expect(t.db.query(`select * from private.count_standings('english')`)).rejects.toThrow();
    await t.actAsOwner();
    await t.db.query(`delete from auth.users where id = $1`, [S2]);
    expect((await kept()).map((r) => r.id)).not.toContain(S2);
  });
});
