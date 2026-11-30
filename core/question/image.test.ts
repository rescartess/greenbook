import { describe, expect, it } from "vitest";
import { questionImageDensity } from "./image";

describe("picture density", () => {
  it("uses the measured value of the picture's own set", () => {
    expect(questionImageDensity("dovudprep/ii/130.webp")).toBe(1.6);
    expect(questionImageDensity("sqb-math/bd7f6e30.png")).toBe(1.3);
    expect(questionImageDensity("full-tests/2026-06/june_int-b-math2-q2.png")).toBe(2.6);
  });

  it("tells the two Math books apart, and month sets from the general full-tests value", () => {
    expect(questionImageDensity("math-books/hard-geometry-093.png")).toBe(1.7);
    expect(questionImageDensity("math-books/mathbook-triangles-010.png")).toBe(2.1);
    expect(questionImageDensity("full-tests/2027-01/x.png")).toBe(1.8);
  });

  it("falls back to the usual value for a new set, and leaves vector drawings at their own size", () => {
    expect(questionImageDensity("new-book/7.png")).toBe(1.7);
    expect(questionImageDensity("cb/abcd1234.svg")).toBe(1);
  });
});
