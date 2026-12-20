import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Safari's engine misplaces a turning point given in pixels on a part inside a drawing (`transform-origin: 50px 50px`
 * on a <g>) whenever the page is zoomed in or out: the dashboard's record swung 40 to 80 px around its place
 * (found 20 Dec 2026). Things that turn inside a drawing are drawn around 0,0, put in place by a fixed
 * `transform="translate(..)"` on a group around them, and turned about `0 0`. Boxes use percent.
 */
const styles = ["app", "core", "features"].flatMap((dir) =>
  (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith(".css")).map((f) => join(dir, f)),
);
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("turning points", () => {
  it.each(styles)("%s gives none in pixels", (file) => {
    const inPixels = withoutComments(readFileSync(file, "utf8")).match(/transform-origin:[^;}]*\d(?:\.\d+)?px[^;}]*/g) ?? [];
    expect(inPixels.filter((rule) => /[1-9]/.test(rule))).toEqual([]);
  });

  it("the record and its arm turn about their own zero point", () => {
    const css = withoutComments(readFileSync("app/globals.css", "utf8"));
    for (const part of ["qt-disc-spin", "qt-disc-arm", "qt-disc-sway"]) {
      expect(css).toMatch(new RegExp(`\\.${part}\\s*\\{[^}]*transform-origin:\\s*0 0;`));
    }
    const player = readFileSync("core/shell/music.tsx", "utf8");
    expect(player).toMatch(/<g transform="translate\(50 50\)">\s*<g className="qt-disc-spin">/);
    expect(player).toMatch(/<g transform="translate\(108 12\)">\s*<g className="qt-disc-arm">/);
  });
});
