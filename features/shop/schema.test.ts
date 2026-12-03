import { describe, expect, it } from "vitest";
import { EMPTY_SHOP, amountText, missing, parseShop, progress } from "./schema";

describe("shop data", () => {
  it("reads what the database sends and drops what it doesn't know", () => {
    const shop = parseShop({
      owner: false,
      balance: { questions: 412, minutes: 90.9 },
      earned: { questions: 812, minutes: 90 },
      items: [
        { id: "deep-blue", kind: "name_tag", name: "Deep blue", price: 400, currency: "questions", owned: true, worn: true },
        { id: "aurora-ring", kind: "frame", name: "Aurora ring", price: 1800, currency: "minutes", owned: false, worn: false },
        { id: "x", kind: "hat", name: "Hat", price: 1, currency: "questions" },
        null,
      ],
    });
    expect(shop.balance).toEqual({ questions: 412, minutes: 90 });
    expect(shop.items.map((i) => i.id)).toEqual(["deep-blue", "aurora-ring"]);
    expect(shop.items[0]).toMatchObject({ owned: true, worn: true });
    expect(parseShop(null)).toEqual(EMPTY_SHOP);
    expect(parseShop({ balance: { questions: -5 } }).balance).toEqual({ questions: 0, minutes: 0 });
  });

  it("says prices in words and how far a balance is", () => {
    expect(amountText(400, "questions")).toBe("400 correct answers");
    expect(amountText(1800, "minutes")).toBe("1,800 minutes");
    expect(amountText(1, "questions")).toBe("1 correct answer");
    expect(amountText(1, "minutes")).toBe("1 minute");
    const frame = { price: 1800, currency: "minutes" as const };
    expect(missing(frame, { questions: 9999, minutes: 450 })).toBe(1350);
    expect(progress(frame, { questions: 0, minutes: 450 })).toBe(0.25);
    expect(missing(frame, { questions: 0, minutes: 2000 })).toBe(0);
    expect(progress({ price: 0, currency: "questions" }, { questions: 0, minutes: 0 })).toBe(1);
  });
});
