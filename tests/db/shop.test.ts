import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

// Migration 0043: the shop (buy with correct answers or minutes practiced; the price is spent),
// what people wear on their profile and the leaderboard, and the owner shown as the owner.
const ADMIN = "aaaaaaaa-0000-4000-8000-0000000005a1";
const S1 = "e1000000-0000-4000-8000-0000000005a2";
const S2 = "e2000000-0000-4000-8000-0000000005a3";
let t: Awaited<ReturnType<typeof freshDatabase>>;
let topic: string;

type Item = { id: string; kind: string; name: string; price: number; listPrice: number; currency: string; owned: boolean; worn: boolean };
type Shop = { owner: boolean; earned: { questions: number; minutes: number }; balance: { questions: number; minutes: number }; items: Item[] };
type Row = { id: string; correct: number; owner: boolean; frame: string | null; nameTag: string | null; background: string | null };

const shop = async () => (await t.one<{ s: Shop }>(`select public.get_shop() s`)).s;
const buy = async (item: string) => (await t.one<{ s: Shop }>(`select public.shop_buy($1) s`, [item])).s;
const wear = async (item: string, on: boolean) => (await t.one<{ s: Shop }>(`select public.shop_wear($1, $2) s`, [item, on])).s;
const item = (s: Shop, id: string) => s.items.find((i) => i.id === id)!;
const board = async () => (await t.one<{ b: { students: number; rows: Row[] } }>(`select public.list_leaderboard('english') b`)).b;

/** Answers the first `right` questions of a 5-question practice correctly and finishes it; it then counts as `minutes` long. */
const practice = async (user: string, right: number, minutes: number) => {
  await t.actAs(user);
  const attempt = (await t.one<{ id: string }>(`select public.start_topic_practice($1, 'all', 1, 5, 'each', null) id`, [topic])).id;
  const s = (await t.one<{ s: { attemptModuleId: string; questions: { id: string }[] } }>(`select public.get_practice_state($1) s`, [attempt])).s;
  for (const q of s.questions.slice(0, right)) await t.db.query(`select public.check_practice_answer($1, $2, 'A')`, [s.attemptModuleId, q.id]);
  await t.db.query(`select public.finish_practice($1)`, [attempt]);
  await t.actAsOwner();
  await t.db.query(`update public.attempts set started_at = finished_at - make_interval(mins => $2) where id = $1`, [attempt, minutes]);
};

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  await t.addUser(S1);
  await t.addUser(S2);
  await t.actAs(ADMIN);
  topic = (await t.one<{ id: string }>(`select id from public.question_sets where kind = 'topic' and title = 'Boundaries' and collection = 'books'`)).id;
  const mod = (await t.one<{ id: string }>(`select id from public.modules where set_id = $1`, [topic])).id;
  const items = Array.from({ length: 5 }, (_, i) => ({ prompt: `S${i + 1}`, choices: [{ id: "A", text: "a" }, { id: "B", text: "b" }], answer: "A", difficulty: "easy" }));
  await t.db.query(`select public.admin_add_questions($1, $2)`, [mod, JSON.stringify(items)]);
  await t.actAsOwner();
  await t.db.query(`update public.questions set status = 'published'`);
  await t.db.query(`update public.question_sets set published = true where id = $1`, [topic]);
  await practice(S1, 3, 90);
}, 60_000);

describe("the shop (0043)", () => {
  it("opens with the owner's prices", async () => {
    await t.actAs(S1);
    const s = await shop();
    expect(s.owner).toBe(false);
    expect(s.items.map((i) => [i.id, i.kind, i.price, i.currency])).toEqual([
      ["deep-blue", "name_tag", 400, "questions"],
      ["ember-hall", "background", 500, "questions"],
      ["aurora-ring", "frame", 1800, "minutes"],
    ]);
    expect(s.earned).toEqual({ questions: 3, minutes: 90 });
    expect(s.balance).toEqual({ questions: 3, minutes: 90 });
    await expect(buy("deep-blue")).rejects.toThrow(/397 more correct answers to go/);
    await expect(buy("aurora-ring")).rejects.toThrow(/1710 more minutes of practice to go/);
    await expect(buy("golden-crown")).rejects.toThrow(/isn’t in the shop/);
  });

  it("takes the price off the balance, once, and puts the item on", async () => {
    // Small prices so three correct answers and ninety minutes can shop.
    await t.actAsOwner();
    await t.db.query(`update private.shop_items set price = case id when 'deep-blue' then 2 when 'ember-hall' then 2 else 60 end`);

    await t.actAs(S1);
    let s = await buy("deep-blue");
    expect(s.balance).toEqual({ questions: 1, minutes: 90 });
    expect(item(s, "deep-blue")).toMatchObject({ owned: true, worn: true });
    s = await buy("deep-blue"); // a second click changes nothing
    expect(s.balance).toEqual({ questions: 1, minutes: 90 });
    await expect(buy("ember-hall")).rejects.toThrow(/1 more correct answers to go/);
    s = await buy("aurora-ring");
    expect(s.balance).toEqual({ questions: 1, minutes: 30 });
    expect(s.earned).toEqual({ questions: 3, minutes: 90 });
  });

  it("shows what is worn on the dashboard profile, the public profile and the leaderboard, and leaves the ranking alone", async () => {
    await t.actAs(S1);
    const mine = (await t.one<{ b: Record<string, unknown> }>(`select public.get_my_banner('english') b`)).b;
    expect(mine).toMatchObject({ correct: 3, owner: false, nameTag: "deep-blue", frame: "aurora-ring", background: null });

    await t.actAs(S2);
    const seen = (await t.one<{ p: Record<string, unknown> }>(`select public.get_student_profile($1, 'english') p`, [S1])).p;
    expect(seen).toMatchObject({ correct: 3, owner: false, nameTag: "deep-blue", frame: "aurora-ring", background: null });
    const b = await board();
    expect(b.rows.find((r) => r.id === S1)).toMatchObject({ correct: 3, owner: false, nameTag: "deep-blue", frame: "aurora-ring", background: null });
    expect(b.rows.find((r) => r.id === S2)).toMatchObject({ frame: null, nameTag: null, background: null });
  });

  it("lets the buyer take an item off and put it back, and nobody else", async () => {
    await t.actAs(S1);
    expect(item(await wear("deep-blue", false), "deep-blue")).toMatchObject({ owned: true, worn: false });
    expect((await t.one<{ b: Record<string, unknown> }>(`select public.get_my_banner('english') b`)).b).toMatchObject({ nameTag: null, frame: "aurora-ring" });
    expect(item(await wear("deep-blue", true), "deep-blue")).toMatchObject({ owned: true, worn: true });
    expect((await shop()).balance).toEqual({ questions: 1, minutes: 30 }); // no refund, no second charge

    await t.actAs(S2);
    await expect(wear("deep-blue", true)).rejects.toThrow(/don’t have that yet/);
    await expect(t.db.query(`select * from private.shop_purchases`)).rejects.toThrow(/permission denied/);
    await expect(t.db.query(`insert into private.shop_purchases (user_id, item_id, price_paid, currency) values ($1, 'ember-hall', 0, 'questions')`, [S2])).rejects.toThrow(/permission denied/);
    await expect(t.db.query(`select private.shop_earned($1)`, [S1])).rejects.toThrow(/permission denied/);
    expect((await shop()).items.every((i) => !i.owned)).toBe(true);
  });

  it("gives the owner everything for free and marks the owner for everyone", async () => {
    await t.actAs(ADMIN);
    let s = await shop();
    expect(s.owner).toBe(true);
    expect(s.balance).toEqual({ questions: 0, minutes: 0 });
    expect(s.items.map((i) => i.price)).toEqual([0, 0, 0]);
    for (const id of ["deep-blue", "ember-hall", "aurora-ring"]) s = await buy(id);
    expect(s.items.every((i) => i.owned && i.worn)).toBe(true);
    expect((await t.one<{ b: Record<string, unknown> }>(`select public.get_my_banner('english') b`)).b).toMatchObject({
      owner: true, nameTag: "deep-blue", frame: "aurora-ring", background: "ember-hall",
    });

    // The owner is on the leaderboard once they have answered, like anyone, with the owner mark.
    await practice(ADMIN, 5, 10);
    await t.actAs(S2);
    const b = await board();
    expect(b.rows[0]).toMatchObject({ id: ADMIN, correct: 5, owner: true, background: "ember-hall" });
    expect(b.rows.filter((r) => r.owner)).toHaveLength(1);
    expect(JSON.stringify(b)).not.toContain("@");

    // 0044: even when the list is cut to the top row, the owner's row still comes with it, for everyone.
    await practice(S2, 5, 10);
    await practice(S2, 5, 300); // more time: S2 is now placed above the owner (same correct, longer practice)
    const short = (await t.one<{ b: { rows: Row[] } }>(`select public.list_leaderboard('english', 1) b`)).b;
    expect(short.rows.map((r) => r.id)).toEqual([S2, ADMIN]);
    expect(short.rows[1]).toMatchObject({ owner: true });
  });

  it("forgets purchases with the account", async () => {
    await t.actAs(S1);
    await t.db.query(`select public.delete_my_account()`);
    await t.actAsOwner();
    expect((await t.one<{ n: number }>(`select count(*)::int n from private.shop_purchases where user_id = $1`, [S1])).n).toBe(0);
  });
});
