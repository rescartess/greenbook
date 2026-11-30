import { describe, expect, it } from "vitest";
// @ts-expect-error Next.js ships its own copy of this without type information.
import { pathToRegexp } from "next/dist/compiled/path-to-regexp";
import { SUBJECT_SLUGS } from "@/core/config/subjects";
import { config } from "../../proxy";

/**
 * The login gate (proxy.ts) only runs for addresses its `matcher` lists. Found 30 Nov 2026: the matcher
 * skipped every address ending in .png, .jpg, .svg, .webp or .woff, so /admin/questions/x.png went
 * straight past the gate and a visitor saw the admin frame (no data: the database refuses visitors,
 * and each page checks again; but the gate must not be skippable).
 */
const gated = (path: string) => config.matcher.some((m) => (pathToRegexp(m) as RegExp).test(path));

describe("login gate", () => {
  it("runs for every address inside the app, whatever it ends in", () => {
    for (const area of [...SUBJECT_SLUGS, "admin", "test", "practice"]) {
      for (const tail of ["", "/x", "/x.png", "/a/b.jpg", "/a/b/c.svg", "/x.webp", "/x.woff2", "/x.jpeg"]) {
        expect(gated(`/${area}${tail}`), `/${area}${tail}`).toBe(true);
      }
    }
  });

  it("still leaves real static files alone", () => {
    for (const path of ["/_next/static/chunks/a.js", "/_next/image", "/icon.svg", "/favicon.ico", "/mathlive/fonts/KaTeX_Main-Regular.woff2"]) {
      expect(gated(path), path).toBe(false);
    }
  });

  it("runs for the public pages too (it keeps the login fresh and moves signed-in visitors off /login)", () => {
    for (const path of ["/", "/login", "/privacy", "/terms", "/auth/callback"]) expect(gated(path), path).toBe(true);
  });
});
