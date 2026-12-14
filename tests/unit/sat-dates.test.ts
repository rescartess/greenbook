import { describe, expect, it } from "vitest";
import { SAT_DATES, satDateLabel, satDay } from "@/core/config/sat-dates";

describe("home page SAT dates", () => {
  it("are in order, one per day", () => {
    const times = SAT_DATES.map((s) => satDay(s).getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(new Set(times).size).toBe(times.length);
  });
  it("read like a person writes them, in any time zone", () => {
    expect(satDateLabel("2027-03-06")).toBe("March 6, 2027");
    expect(satDay("2027-03-06").getHours()).toBe(7);
    expect(satDay("2027-03-06").getMinutes()).toBe(45);
  });
});
