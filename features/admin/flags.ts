import "server-only";
import { cache } from "react";
import { AUTH_ENABLED } from "@/core/config/supabase";
import { createDbClient } from "@/core/db/server";
import { avatarUrl } from "@/core/shell";
import type { FlagReason } from "./flag-format";
import type { SignIn } from "./students";

// Admin › Flagged (migration 0039): accounts that may be copying questions. The database refuses anyone who isn't an admin.

export type FlaggedAccount = {
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  joined: string;
  via: SignIn;
  /** Still waiting for the admin; false once marked as checked. */
  open: boolean;
  checkedAt: string | null;
  firstAt: string;
  lastAt: string;
  reasons: FlagReason[];
  openedDay: number;
  openedWeek: number;
  answeredDay: number;
  answeredWeek: number;
};

type RawRow = Omit<FlaggedAccount, "avatarUrl"> & { avatar: string | null };

export async function listFlags(): Promise<{ open: number; rows: FlaggedAccount[] }> {
  const supabase = await createDbClient();
  const { data, error } = await supabase.rpc("admin_list_flags");
  if (error) throw new Error(`Could not load flagged accounts: ${error.message}`);
  const raw = data as unknown as { open: number; rows: RawRow[] };
  return { open: raw.open, rows: raw.rows.map(({ avatar, ...r }) => ({ ...r, avatarUrl: avatarUrl(avatar) })) };
}

/**
 * How many students have a flag the admin hasn't checked: the red number in the admin menu.
 * Asked once per page. Anyone who isn't an admin (or a failed call) gets 0, so the menu never breaks a page.
 */
export const countFlags = cache(async (): Promise<number> => {
  if (!AUTH_ENABLED) return 0;
  const supabase = await createDbClient();
  const { data, error } = await supabase.rpc("admin_count_flags");
  return error || typeof data !== "number" ? 0 : data;
});
