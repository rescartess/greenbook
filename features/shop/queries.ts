import "server-only";
import { cache } from "react";
import { createDbClient } from "@/core/db/server";
import { EMPTY_SHOP, parseShop, type Shop } from "./schema";

/** The shop for the signed-in student: balance, items, what is owned and worn. Asked once per page. */
export const getShop = cache(async (): Promise<Shop> => {
  const supabase = await createDbClient();
  const { data, error } = await supabase.rpc("get_shop");
  return error ? EMPTY_SHOP : parseShop(data);
});
