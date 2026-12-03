"use server";

import { revalidatePath } from "next/cache";
import { createDbClient } from "@/core/db/server";

export type ShopResult = { ok: boolean; message: string | null };

const isItemId = (id: string) => /^[a-z0-9-]{1,40}$/.test(id);

/** Buys one item. The database checks the balance and takes the price off; the item is put on at once. */
export async function buyItem(itemId: string): Promise<ShopResult> {
  if (!isItemId(itemId)) return { ok: false, message: "That isn’t in the shop." };
  const supabase = await createDbClient();
  const { error } = await supabase.rpc("shop_buy", { p_item: itemId });
  if (error) {
    // P0030: not enough yet (the message says how much is missing). P0002: no such item.
    return { ok: false, message: error.code === "P0030" || error.code === "P0002" ? error.message : "It didn’t go through. Try again in a minute." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: null };
}

/** Puts a bought item on, or takes it off. */
export async function wearItem(itemId: string, on: boolean): Promise<ShopResult> {
  if (!isItemId(itemId)) return { ok: false, message: "That isn’t in the shop." };
  const supabase = await createDbClient();
  const { error } = await supabase.rpc("shop_wear", { p_item: itemId, p_on: on });
  if (error) return { ok: false, message: "It didn’t go through. Try again in a minute." };
  revalidatePath("/", "layout");
  return { ok: true, message: null };
}
