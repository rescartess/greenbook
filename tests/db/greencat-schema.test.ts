import { beforeAll, describe, expect, it } from "vitest";
import { freshDatabase } from "./db";

// Migration 0047: Greencat's data lives in its own schema, reachable only by Greencat's server.
const STUDENT = "c1000000-0000-4000-8000-000000000471";
let t: Awaited<ReturnType<typeof freshDatabase>>;

const fails = async (sql: string) => {
  try { await t.db.query(sql); } catch { return true; }
  return false;
};

beforeAll(async () => {
  t = await freshDatabase();
  await t.addUser(STUDENT);
});

describe("greencat schema", () => {
  it("lets Greencat's server make and use its tables there, by their plain names", async () => {
    await t.db.exec(`reset role; set role greencat_app; set search_path = greencat;`);
    await t.db.exec(`create table if not exists gc_sets (id text primary key, doc jsonb not null)`);
    await t.db.query(`insert into gc_sets values ('s1', '{"title":"225 Upper Set 1"}')`);
    expect((await t.one<{ n: number }>(`select count(*)::int n from greencat.gc_sets`)).n).toBe(1);
  });

  it("keeps Greencat's server out of QuantumTest's data", async () => {
    await t.db.exec(`reset role; set role greencat_app;`);
    expect(await fails(`select * from public.profiles`)).toBe(true);
    expect(await fails(`select * from private.bans`)).toBe(true);
    expect(await fails(`create table public.gc_x (id int)`)).toBe(true);
  });

  it("keeps students and visitors out of Greencat's data", async () => {
    await t.actAs(STUDENT);
    expect(await fails(`select * from greencat.gc_sets`)).toBe(true);
    await t.db.exec(`reset role; set role anon;`);
    expect(await fails(`select * from greencat.gc_sets`)).toBe(true);
  });

  it("makes a connection address only for the owner, with a new password each time", async () => {
    await t.actAs(STUDENT);
    expect(await fails(`select private.greencat_connection_url()`)).toBe(true);
    await t.actAsOwner();
    const a = (await t.one<{ u: string }>(`select private.greencat_connection_url() u`)).u;
    const b = (await t.one<{ u: string }>(`select private.greencat_connection_url() u`)).u;
    expect(a).toMatch(/^postgresql:\/\/greencat_app\.pgpotvnyomwrlmnhzcmy:[0-9a-f]{64}@aws-0-eu-central-1\.pooler\.supabase\.com:5432\/postgres$/);
    expect(a).not.toBe(b);
  });
});
