import { describe, expect, it } from "vitest";
import { THEME_SCRIPT } from "@/core/layout/ThemeToggle";

/** Runs the before-paint script against a fake page and returns the attributes it set. */
function run(saved: Record<string, string>, computer: { hardwareConcurrency?: number; deviceMemory?: number; lessTransparency?: boolean } = { hardwareConcurrency: 8 }) {
  const attrs: Record<string, string> = {};
  const document = { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } };
  const localStorage = { getItem: (k: string) => saved[k] ?? null };
  const matchMedia = (q: string) => ({ matches: q.includes("prefers-reduced-transparency") && computer.lessTransparency === true });
  new Function("document", "localStorage", "navigator", "matchMedia", THEME_SCRIPT)(document, localStorage, computer, matchMedia);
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

describe("plain glass for weak computers, before the first paint", () => {
  const lite = (saved: Record<string, string>, computer?: Parameters<typeof run>[1]) => "data-qt-lite" in run(saved, computer);
  it("leaves a strong computer with the full glass", () => {
    expect(lite({}, { hardwareConcurrency: 8, deviceMemory: 8 })).toBe(false);
    expect(lite({}, { hardwareConcurrency: 10 })).toBe(false);
  });
  it("marks a computer with few processor threads or little memory", () => {
    expect(lite({}, { hardwareConcurrency: 4 })).toBe(true);
    expect(lite({}, { hardwareConcurrency: 2, deviceMemory: 8 })).toBe(true);
    expect(lite({}, { hardwareConcurrency: 8, deviceMemory: 4 })).toBe(true);
  });
  it("marks a computer whose owner asked for less transparency", () => {
    expect(lite({}, { hardwareConcurrency: 12, lessTransparency: true })).toBe(true);
  });
  it("doesn't guess when the browser tells nothing", () => {
    expect(lite({}, {})).toBe(false);
  });
  it("can be forced on and off by hand", () => {
    expect(lite({ glass: "plain" }, { hardwareConcurrency: 16 })).toBe(true);
    expect(lite({ glass: "full" }, { hardwareConcurrency: 2, lessTransparency: true })).toBe(false);
  });
  it("never changes the design or the theme", () => {
    expect(run({ design: "study", theme: "light" }, { hardwareConcurrency: 2 })).toEqual({ "data-theme": "light", "data-design": "study", "data-qt-lite": "" });
  });
});
