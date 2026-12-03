import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

// Migration 0031: unique names, staff-looking names refused, hourly limits, admin moderation.
const ADMIN = "aaaaaaaa-0000-4000-8000-0000000000f1";
const S1 = "c1000000-0000-4000-8000-0000000000f2";
const S2 = "c2000000-0000-4000-8000-0000000000f3";
let t: Awaited<ReturnType<typeof freshDatabase>>;
let topic: string;

const newUser = (id: string, email: string, fullName?: string) =>
  t.db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, JSON.stringify(fullName ? { full_name: fullName } : {})]);
const nameOf = async (id: string) => (await t.one<{ n: string }>(`select display_name n from public.profiles where id = $1`, [id])).n;

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  await t.addUser(S1);
  await t.addUser(S2);
  await t.actAs(ADMIN);
  topic = (await t.one<{ id: string }>(`select id from public.question_sets where kind = 'topic' and title = 'Boundaries' and collection = 'books'`)).id;
  const mod = (await t.one<{ id: string }>(`select id from public.modules where set_id = $1`, [topic])).id;
  await t.db.query(`select public.admin_add_questions($1, $2)`, [
    mod,
    JSON.stringify([{ prompt: "Q1", choices: [{ id: "A", text: "a" }, { id: "B", text: "b" }], answer: "A", difficulty: "easy" }]),
  ]);
  await t.actAsOwner();
  await t.db.query(`update public.questions set status = 'published' where prompt = 'Q1'`);
  await t.db.query(`update public.question_sets set published = true where id = $1`, [topic]);
});

describe("names (0031)", () => {
  it("gives a new account a free name, numbering repeats", async () => {
    await t.actAsOwner();
    await newUser("d1000000-0000-4000-8000-000000000001", "ali1@test.local", "  Ali   Valiyev ");
    await newUser("d2000000-0000-4000-8000-000000000002", "ali2@test.local", "ali valiyev");
    await newUser("d3000000-0000-4000-8000-000000000003", "admin@test.local");
    expect(await nameOf("d1000000-0000-4000-8000-000000000001")).toBe("Ali Valiyev");
    expect(await nameOf("d2000000-0000-4000-8000-000000000002")).toBe("ali valiyev 2");
    expect(await nameOf("d3000000-0000-4000-8000-000000000003")).toBe("Student");
  });

  it("won't let two students share a name, or a student look like staff", async () => {
    await t.actAs(S1);
    await t.db.query(`update public.profiles set display_name = 'Madina' where id = $1`, [S1]);
    await t.actAs(S2);
    await expect(t.db.query(`update public.profiles set display_name = 'MADINA' where id = $1`, [S2])).rejects.toThrow(/profiles_display_name_unique/);
    for (const bad of ["Admin", "a.d.m.i.n", "Quantum Test", "Support!"]) {
      await expect(t.db.query(`update public.profiles set display_name = $1 where id = $2`, [bad, S2])).rejects.toThrow(/profiles_display_name_reserved/);
    }
    // 0034: a staff word as one of the words, or the site's name anywhere, is refused too.
    for (const bad of ["QuantumTest Admin", "Admin Team", "admin_2", "The Moderator", "QuantumTestOfficial", "Support Quantum-Test"]) {
      await expect(t.db.query(`update public.profiles set display_name = $1 where id = $2`, [bad, S2])).rejects.toThrow(/profiles_display_name_reserved/);
    }
    // Ordinary names that only contain those letters stay fine.
    for (const good of ["Admina", "Badminton fan", "Modesto", "Mustaffa", "Roots"]) {
      await t.db.query(`update public.profiles set display_name = $1 where id = $2`, [good, S2]);
    }
    await expect(t.db.query(`update public.profiles set display_name = ' Spaced' where id = $1`, [S2])).rejects.toThrow(/profiles_display_name_trimmed/);
    await t.db.query(`update public.profiles set display_name = 'Madina 2' where id = $1`, [S2]);
  });
});

describe("hourly limits (0031; 15 starts an hour since 0042)", () => {
  it("allows 15 starts in an hour, then refuses; old ones stop counting", async () => {
    await t.actAs(S1);
    for (let i = 0; i < 15; i++) {
      await t.one(`select public.start_topic_practice($1, 'all', 1, 1, 'each', null, $2) id`, [topic, `P${i}`]);
    }
    await expect(t.one(`select public.start_topic_practice($1, 'all', 1, 1, 'each', null, 'P16') id`, [topic])).rejects.toThrow(/15 tests and practices in an hour/);
    await t.actAsOwner();
    await t.db.query(`update public.attempts set started_at = now() - interval '61 minutes' where user_id = $1`, [S1]);
    await t.actAs(S1);
    await t.one(`select public.start_topic_practice($1, 'all', 1, 1, 'each', null, 'Again') id`, [topic]);
  });

  it("doesn't limit the admin", async () => {
    await t.actAs(ADMIN);
    for (let i = 0; i < 22; i++) await t.one(`select public.start_topic_practice($1, 'all', 1, 1, 'each', null, $2) id`, [topic, `A${i}`]);
  });
});

describe("moderation (0031)", () => {
  it("lets only the admin reset a name, remove a bio or a photo, and logs it", async () => {
    await t.actAs(S2);
    await t.db.query(`update public.profiles set bio = 'rude words', avatar_path = $2 where id = $1`, [S2, `${S2}/me.webp`]);
    await expect(t.one(`select public.admin_moderate_profile($1, 'bio')`, [S1])).rejects.toThrow(/Admins only/);

    await t.actAs(ADMIN);
    const r = await t.one<{ r: { name: string; oldPhoto: string | null } }>(`select public.admin_moderate_profile($1, 'name') r`, [S2]);
    expect(r.r.name).toBe("Student c20000");
    await t.one(`select public.admin_moderate_profile($1, 'bio')`, [S2]);
    const p = await t.one<{ r: { oldPhoto: string } }>(`select public.admin_moderate_profile($1, 'photo') r`, [S2]);
    expect(p.r.oldPhoto).toBe(`${S2}/me.webp`);
    await expect(t.one(`select public.admin_moderate_profile($1, 'name')`, [ADMIN])).rejects.toThrow(/can’t be moderated/);

    await t.actAsOwner();
    const row = await t.one<{ display_name: string; bio: string | null; avatar_path: string | null; logs: number }>(
      `select display_name, bio, avatar_path, (select count(*)::int from private.moderation_log where student_id = $1) logs from public.profiles where id = $1`,
      [S2],
    );
    expect(row).toEqual({ display_name: "Student c20000", bio: null, avatar_path: null, logs: 3 });
  });
});
