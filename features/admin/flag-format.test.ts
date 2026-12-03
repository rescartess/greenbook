import { describe, expect, it } from "vitest";
import { FLAG_RULES, activityText, flaggedLabel, reasonText } from "./flag-format";

describe("flag wording", () => {
  it("says each reason as a sentence with the number", () => {
    expect(reasonText({ rule: "opened_day", amount: 1227 })).toBe("Opened 1,227 questions in 24 hours");
    expect(reasonText({ rule: "opened_week", amount: 1615 })).toBe("Opened 1,615 questions in 7 days");
    expect(reasonText({ rule: "rapid_starts", amount: 12 })).toBe("Started 12 tests or practices in one hour");
    expect(reasonText({ rule: "blank_finishes", amount: 214 })).toBe("Finished without answering and saw the answers to 214 questions");
  });

  it("counts accounts in plain words", () => {
    expect(flaggedLabel(1)).toBe("1 account flagged");
    expect(flaggedLabel(3)).toBe("3 accounts flagged");
    expect(activityText(1227, 110)).toBe("Opened 1,227, answered 110");
  });

  it("explains every rule the database has", () => {
    expect(FLAG_RULES.map((r) => r.rule).sort()).toEqual(["blank_finishes", "opened_day", "opened_week", "rapid_starts"]);
  });
});
