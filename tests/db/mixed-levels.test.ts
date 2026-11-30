import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

const ADMIN = "aaaaaaaa-0000-4000-8000-0000000000f1";
const S1 = "bbbbbbbb-0000-4000-8000-0000000000f2";
const S2 = "bbbbbbbb-0000-4000-8000-0000000000f3";
let t: Awaited<ReturnType<typeof freshDatabase>>;
let topic: string;

// A topic added the way books are: 30 easy, then 20 medium, then 10 hard.
const LEVELS = [...Array(30).fill("easy"), ...Array(20).fill("medium"), ...Array(10).fill("hard")] as string[];

type Q = { prompt: string; difficulty: string };
const prompts = (qs: Q[]) => qs.map((q) => q.prompt);
const number = (p: string) => Number(p.slice(1));

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  await t.addUser(S1);
  await t.addUser(S2);
  await t.actAs(ADMIN);
  topic = (await t.one<{ id: string }>(`select id from public.question_sets where kind = 'topic' and title = 'Transitions' and collection = 'books'`)).id;
  const mod = (await t.one<{ id: string }>(`select id from public.modules where set_id = $1`, [topic])).id;
  const items = LEVELS.map((difficulty, i) => ({ prompt: `T${i + 1}`, choices: [{ id: "A", text: "a" }, { id: "B", text: "b" }], answer: "A", difficulty }));
  await t.db.query(`select public.admin_add_questions($1, $2)`, [mod, JSON.stringify(items)]);
  await t.db.query(`update public.questions set status = 'published' where prompt like 'T%'`);
  await t.db.query(`update public.question_sets set published = true where id = $1`, [topic]);
});

const practice = async (who: string, difficulty: string, from: number, count: number) => {
  await t.actAs(who);
  const id = (await t.one<{ id: string }>(`select public.start_topic_practice($1, $2, $3, $4, 'end', null) id`, [topic, difficulty, from, count])).id;
  return (await t.one<{ s: { questions: Q[] } }>(`select public.get_practice_state($1) s`, [id])).s.questions;
};

describe("all levels mixes easy, medium and hard (0038)", () => {
  it("every block of 20 holds all three levels, about in the topic's proportions", async () => {
    for (const from of [1, 21, 41]) {
      const qs = await practice(S1, "all", from, 20);
      const count = (d: string) => qs.filter((q) => q.difficulty === d).length;
      expect(qs).toHaveLength(20);
      expect(count("easy")).toBeGreaterThanOrEqual(8);
      expect(count("medium")).toBeGreaterThanOrEqual(5);
      expect(count("hard")).toBeGreaterThanOrEqual(2);
    }
  });

  it("gives every student the same questions in the same order", async () => {
    const a = prompts(await practice(S1, "all", 1, 20));
    const b = prompts(await practice(S2, "all", 1, 20));
    expect(b).toEqual(a);
  });

  it("covers every question once across the blocks, and keeps each level in its own order", async () => {
    const all = [...(await practice(S1, "all", 1, 30)), ...(await practice(S1, "all", 31, 30))];
    expect(new Set(prompts(all)).size).toBe(60);
    for (const level of ["easy", "medium", "hard"]) {
      const order = all.filter((q) => q.difficulty === level).map((q) => number(q.prompt));
      expect(order).toEqual([...order].sort((x, y) => x - y));
    }
    // Not a plain easy, medium, hard rotation either.
    const first9 = all.slice(0, 9).map((q) => q.difficulty[0]).join("");
    expect(first9).not.toBe("emhemhemh");
  });

  it("one level keeps its numbering exactly as before", async () => {
    expect(prompts(await practice(S1, "easy", 1, 5))).toEqual(["T1", "T2", "T3", "T4", "T5"]);
    expect(prompts(await practice(S1, "hard", 3, 2))).toEqual(["T53", "T54"]);
  });

  it("the topic page lists the questions in the same mixed order", async () => {
    await t.actAs(S2);
    const page = (await t.one<{ t: { items: { d: string }[] } }>(`select public.get_topic($1) t`, [topic])).t.items.map((i) => i.d);
    const started = (await practice(S2, "all", 1, 60)).map((q) => q.difficulty);
    expect(page).toEqual(started);
  });
});
