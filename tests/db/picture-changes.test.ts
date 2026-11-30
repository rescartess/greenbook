import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

const ADMIN = "aaaaaaaa-0000-4000-8000-0000000000c1";
const STUDENT = "bbbbbbbb-0000-4000-8000-0000000000c2";
let t: Awaited<ReturnType<typeof freshDatabase>>;
let question: string;

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  await t.addUser(STUDENT);
  await t.actAs(ADMIN);
  const skill = (await t.one<{ id: number }>(`select id from public.skills where slug = 'english-transitions'`)).id;
  const topic = (await t.one<{ id: string }>(`select public.admin_create_set('topic', 'T', 'english', $1, null) id`, [skill])).id;
  const mod = (await t.one<{ id: string }>(`select id from public.modules where set_id = $1`, [topic])).id;
  const item = { prompt: "Q", choices: [{ id: "A", text: "a" }, { id: "B", text: "b" }], answer: "A", explanation: "x", skill_id: skill, difficulty: "easy" };
  await t.db.query(`select public.admin_add_questions($1, $2)`, [mod, JSON.stringify([item])]);
  question = (await t.one<{ id: string }>(`select id from public.questions limit 1`)).id;
  await t.db.query(`update public.questions set image_path = 'sqb-math/abcd1234.png', status = 'published' where id = $1`, [question]);
});

const pathNow = async () => (await t.one<{ image_path: string | null }>(`select image_path from public.questions where id = $1`, [question])).image_path;

describe("swapping a question's picture (0037)", () => {
  it("a student can't swap or restore a picture, or read the record", async () => {
    await t.actAs(STUDENT);
    await expect(t.db.query(`select public.admin_replace_picture($1, 'cb/abcd1234.svg')`, [question])).rejects.toThrow(/Admins only/);
    await expect(t.db.query(`select public.admin_restore_picture($1)`, [question])).rejects.toThrow(/Admins only/);
    await expect(t.db.query(`select * from private.picture_changes`)).rejects.toThrow(/permission denied/);
    await t.actAs(ADMIN);
    expect(await pathNow()).toBe("sqb-math/abcd1234.png");
  });

  it("an admin swaps it, the old path is written down, and odd paths are refused", async () => {
    await t.actAs(ADMIN);
    for (const bad of ["../secret.png", "https://evil.example/x.svg", "", "cb/a b.svg", "/cb/x.svg"]) {
      await expect(t.db.query(`select public.admin_replace_picture($1, $2)`, [question, bad])).rejects.toThrow(/isn’t allowed/);
    }
    const before = (await t.one<{ p: string }>(`select public.admin_replace_picture($1, 'cb/abcd1234.svg') p`, [question])).p;
    expect(before).toBe("sqb-math/abcd1234.png");
    expect(await pathNow()).toBe("cb/abcd1234.svg");
    // Doing it again changes nothing and adds no record.
    await t.db.query(`select public.admin_replace_picture($1, 'cb/abcd1234.svg')`, [question]);
    await t.db.exec(`reset role;`);
    const log = (await t.db.query<{ old_path: string; new_path: string; changed_by: string }>(`select old_path, new_path, changed_by from private.picture_changes order by id`)).rows;
    expect(log).toEqual([{ old_path: "sqb-math/abcd1234.png", new_path: "cb/abcd1234.svg", changed_by: ADMIN }]);
  });

  it("restore puts the first picture back, even after two swaps", async () => {
    await t.actAs(ADMIN);
    await t.db.query(`select public.admin_replace_picture($1, 'cb/abcd1234-v2.svg')`, [question]);
    const first = (await t.one<{ p: string }>(`select public.admin_restore_picture($1) p`, [question])).p;
    expect(first).toBe("sqb-math/abcd1234.png");
    expect(await pathNow()).toBe("sqb-math/abcd1234.png");
  });
});
