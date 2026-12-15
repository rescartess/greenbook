import { describe, expect, it } from "vitest";
import { THEME_SCRIPT } from "@/core/layout/ThemeToggle";

/** Runs the before-paint script against a fake page and returns the attributes it set. */
function run(saved: Record<string, string>) {
  const attrs: Record<string, string> = {};
  const document = { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } };
  const localStorage = { getItem: (k: string) => saved[k] ?? null };
  new Function("document", "localStorage", THEME_SCRIPT)(document, localStorage);
  return attrs;
}

describe("design and theme before the first paint", () => {
  it("gives new visitors Midnight, which is always dark", () => {
    expect(run({})).toEqual({ "data-theme": "dark", "data-design": "midnight" });
  });
  it("keeps Midnight dark even when light was saved", () => {
    expect(run({ design: "midnight", theme: "light" })).toEqual({ "data-theme": "dark", "data-design": "midnight" });
  });
  it("keeps Winter dark too (night only since 16 Dec 2026)", () => {
    expect(run({ design: "winter", theme: "light" })).toEqual({ "data-theme": "dark", "data-design": "winter" });
  });
  it("leaves students who picked another design as they were", () => {
    expect(run({ design: "study", theme: "light" })).toEqual({ "data-theme": "light", "data-design": "study" });
    expect(run({ design: "default", theme: "dark" })).toEqual({ "data-theme": "dark" });
    expect(run({ design: "rainbow" })).toEqual({ "data-theme": "light", "data-design": "strawberry" });
  });
});
