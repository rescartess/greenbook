import "server-only";
import { cache } from "react";
import { AUTH_ENABLED } from "@/core/config/supabase";
import { createDbClient } from "@/core/db/server";

// Bans (migration 0046). The owner bans and unbans; the database refuses every request of a banned account.

export type Bans = {
  /** False when the database is not checking bans (its request hook is off): the admin is warned. */
  active: boolean;
  /** Student id → when they were banned. */
  banned: Record<string, string>;
};

/** Who is banned right now. Asked once per page; the database refuses anyone who isn't an admin. */
export const listBans = cache(async (): Promise<Bans> => {
  if (!AUTH_ENABLED) return { active: true, banned: {} };
  const supabase = await createDbClient();
  const { data, error } = await supabase.rpc("admin_list_bans");
  if (error) throw new Error(`Could not load bans: ${error.message}`);
  const raw = data as unknown as { active: boolean; banned: { userId: string; at: string }[] };
  return { active: raw.active, banned: Object.fromEntries(raw.banned.map((b) => [b.userId, b.at])) };
});
