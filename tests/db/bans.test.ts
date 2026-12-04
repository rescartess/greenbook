import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

// Migration 0046: the owner bans and unbans students. A banned account is refused before every request.
const ADMIN = "aaaaaaaa-0000-4000-8000-0000000004b1";
const CHEAT = "c1000000-0000-4000-8000-0000000004b2";
const HONEST = "c2000000-0000-4000-8000-0000000004b3";
let t: Awaited<ReturnType<typeof freshDatabase>>;

type Bans = { active: boolean; banned: { userId: string; at: string }[] };

/** What the Data API does first on every request. */
const request = (user: string | null) =>
  (async () => {
    if (user) await t.actAs(user);
    else await t.db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);`);
    await t.db.query(`select public.check_request()`);
  })();
const setBan = async (user: string, banned: boolean) => {
  await t.actAs(ADMIN);
  return (await t.one<{ b: boolean }>(`select public.admin_set_ban($1, $2) b`, [user, banned])).b;
};
const bans = async () => {
  await t.actAs(ADMIN);
  return (await t.one<{ b: Bans }>(`select public.admin_list_bans() b`)).b;
};
const log = async () => {
  await t.actAsOwner();
  return (await t.db.query<{ action: string; student_id: string }>(`select action, student_id from private.moderation_log order by id`)).rows;
};

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(ADMIN, "admin");
  await t.addUser(CHEAT);
  await t.addUser(HONEST);
});

describe("bans", () => {
  it("lets everyone through while nobody is banned", async () => {
    await expect(request(CHEAT)).resolves.toBeUndefined();
    await expect(request(HONEST)).resolves.toBeUndefined();
    await expect(request(ADMIN)).resolves.toBeUndefined();
    await expect(request(null)).resolves.toBeUndefined();
    expect((await bans()).banned).toEqual([]);
  });

  it("refuses every request of a banned student, and only theirs", async () => {
    expect(await setBan(CHEAT, true)).toBe(true);
    await expect(request(CHEAT)).rejects.toMatchObject({ code: "P0040", message: "This account is paused." });
    await expect(request(HONEST)).resolves.toBeUndefined();
    await expect(request(ADMIN)).resolves.toBeUndefined();
    await expect(request(null)).resolves.toBeUndefined();
    const list = await bans();
    expect(list.banned.map((b) => b.userId)).toEqual([CHEAT]);
  });

  it("banning twice changes nothing and is logged once", async () => {
    expect(await setBan(CHEAT, true)).toBe(true);
    expect(await log()).toEqual([{ action: "ban", student_id: CHEAT }]);
  });

  it("unban lets the student back in, with their work untouched", async () => {
    expect(await setBan(CHEAT, false)).toBe(false);
    await expect(request(CHEAT)).resolves.toBeUndefined();
    expect((await bans()).banned).toEqual([]);
    expect(await log()).toEqual([
      { action: "ban", student_id: CHEAT },
      { action: "unban", student_id: CHEAT },
    ]);
    // Unbanning someone who isn't banned is fine and writes nothing.
    expect(await setBan(HONEST, false)).toBe(false);
    expect(await log()).toHaveLength(2);
  });

  it("only the admin bans, and never an admin", async () => {
    await t.actAs(HONEST);
    await expect(t.db.query(`select public.admin_set_ban($1, true)`, [CHEAT])).rejects.toMatchObject({ code: "42501" });
    await expect(t.db.query(`select public.admin_list_bans()`)).rejects.toMatchObject({ code: "42501" });
    await t.actAs(ADMIN);
    await expect(t.db.query(`select public.admin_set_ban($1, true)`, [ADMIN])).rejects.toMatchObject({ code: "42501" });
    await expect(t.db.query(`select public.admin_set_ban($1, true)`, ["99999999-0000-4000-8000-000000000000"])).rejects.toMatchObject({ code: "P0002" });
    // A student can't read or change the list directly.
    await t.actAs(HONEST);
    await expect(t.db.query(`select * from private.bans`)).rejects.toThrow();
    await expect(t.db.query(`delete from private.bans`)).rejects.toThrow();
  });

  it("an admin is never stopped, even if a ban row for them appears", async () => {
    await t.actAsOwner();
    await t.db.query(`insert into private.bans (user_id) values ($1)`, [ADMIN]);
    await expect(request(ADMIN)).resolves.toBeUndefined();
    await t.actAsOwner();
    await t.db.query(`delete from private.bans where user_id = $1`, [ADMIN]);
  });

  it("tells the admin whether bans are being enforced for this request", async () => {
    // The mark lives for one transaction, like one Data API request.
    await t.actAs(ADMIN);
    await t.db.exec(`begin`);
    await t.db.query(`select public.check_request()`);
    const on = (await t.one<{ b: Bans }>(`select public.admin_list_bans() b`)).b.active;
    await t.db.exec(`commit`);
    expect(on).toBe(true);
    // Without the hook (nothing ran first), the admin is told so.
    expect((await bans()).active).toBe(false);
  });

  it("a deleted account takes its ban with it", async () => {
    await setBan(CHEAT, true);
    await t.actAsOwner();
    await t.db.query(`delete from auth.users where id = $1`, [CHEAT]);
    expect((await bans()).banned).toEqual([]);
  });
});
