// What the shop page shows (migration 0043), read safely from the database's answer. No database here, so it can be tested.

export type Currency = "questions" | "minutes";
export type ItemKind = "frame" | "name_tag" | "background";

export type ShopItem = {
  id: string;
  kind: ItemKind;
  name: string;
  /** What this person pays: 0 for the owner. */
  price: number;
  currency: Currency;
  owned: boolean;
  worn: boolean;
};

export type Shop = {
  /** The site's owner gets everything for free. */
  owner: boolean;
  balance: Record<Currency, number>;
  earned: Record<Currency, number>;
  items: ShopItem[];
};

export const EMPTY_SHOP: Shop = { owner: false, balance: { questions: 0, minutes: 0 }, earned: { questions: 0, minutes: 0 }, items: [] };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const pair = (v: unknown): Record<Currency, number> => {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { questions: num(x.questions), minutes: num(x.minutes) };
};
const KINDS: readonly ItemKind[] = ["frame", "name_tag", "background"];

export function parseShop(data: unknown): Shop {
  if (!data || typeof data !== "object" || Array.isArray(data)) return EMPTY_SHOP;
  const d = data as Record<string, unknown>;
  const items = (Array.isArray(d.items) ? d.items : []).flatMap((raw): ShopItem[] => {
    const x = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    if (typeof x.id !== "string" || typeof x.name !== "string" || !KINDS.includes(x.kind as ItemKind)) return [];
    return [{
      id: x.id,
      kind: x.kind as ItemKind,
      name: x.name,
      price: num(x.price),
      currency: x.currency === "minutes" ? "minutes" : "questions",
      owned: x.owned === true,
      worn: x.worn === true,
    }];
  });
  return { owner: d.owner === true, balance: pair(d.balance), earned: pair(d.earned), items };
}

export const KIND_LABEL: Record<ItemKind, string> = { frame: "Photo frame", name_tag: "Name tag", background: "Profile background" };

const count = (n: number) => n.toLocaleString("en-US");

/** "400 correct answers", "1 minute". */
export function amountText(n: number, currency: Currency): string {
  return currency === "questions" ? `${count(n)} correct ${n === 1 ? "answer" : "answers"}` : `${count(n)} ${n === 1 ? "minute" : "minutes"}`;
}

/** How far the balance is from the price: 0 when it is enough. */
export function missing(item: Pick<ShopItem, "price" | "currency">, balance: Record<Currency, number>): number {
  return Math.max(0, item.price - balance[item.currency]);
}

/** Share of the price already earned, 0 to 1, for the bar under a locked item. */
export function progress(item: Pick<ShopItem, "price" | "currency">, balance: Record<Currency, number>): number {
  return item.price <= 0 ? 1 : Math.min(1, balance[item.currency] / item.price);
}
