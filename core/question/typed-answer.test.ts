import { describe, expect, it } from "vitest";
import { cleanTypedAnswer, TYPED_ANSWER_INPUT } from "./typed-answer";

describe("typed Math answers", () => {
  it("keeps digits, a decimal point, fractions and negatives", () => {
    expect(cleanTypedAnswer("3/4")).toBe("3/4");
    expect(cleanTypedAnswer("-2.5")).toBe("-2.5");
    expect(cleanTypedAnswer("25")).toBe("25");
  });

  it("drops letters and other signs", () => {
    expect(cleanTypedAnswer("2a5 x=")).toBe("25");
    expect(cleanTypedAnswer("1 000")).toBe("1000");
  });

  it("reads a comma as the decimal point and a real minus sign as a minus (Russian and Uzbek keyboards)", () => {
    expect(cleanTypedAnswer("1,5")).toBe("1.5");
    expect(cleanTypedAnswer("−7")).toBe("-7");
    expect(cleanTypedAnswer("–3/2")).toBe("-3/2");
  });

  it("opens a keyboard that can type / and - on phones", () => {
    // The "decimal" number pad on iPhones has neither key.
    expect(TYPED_ANSWER_INPUT.inputMode).toBe("text");
  });
});
