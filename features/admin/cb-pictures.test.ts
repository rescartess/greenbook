import { describe, expect, it } from "vitest";
import { cbDrawingPath, cbStem, cleanSvg, DRAWING_FONTS, findCbEntry, singleDrawing, withSafeFonts } from "./cb-pictures";

const shape = `<polygon points="163 108 312 202 14 202" fill="none" stroke="#231f20"/>`.repeat(4);
const drawing = (extra = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="327.078" height="267.707" viewBox="0 0 327.078 267.707" role="img" aria-label="A diagram of 2 triangles. &quot;Not to scale&quot;">${shape}${extra}</svg>`;

describe("finding College Board's drawing for one of our pictures", () => {
  it("reads the id from our SQB picture names only", () => {
    expect(cbStem("sqb-math/bd7f6e30.png")).toBe("bd7f6e30");
    expect(cbStem("sqb-2026-11/afc3fa59.webp")).toBe("afc3fa59");
    expect(cbStem("sqb/ii/232.webp")).toBeNull();
    expect(cbStem("math-books/hard-geometry-093.png")).toBeNull();
    expect(cbDrawingPath("afc3fa59")).toBe("cb/afc3fa59.svg");
  });

  it("matches newer questions by the start of their id and older ones by their short id", () => {
    const list = [{ external_id: "afc3fa59-85cb-4d0f", questionId: "e8b9be7a" }, { external_id: "", questionId: "bd7f6e30", ibn: "11114-DC" }];
    expect(findCbEntry(list, "afc3fa59")).toBe(list[0]);
    expect(findCbEntry(list, "bd7f6e30")).toBe(list[1]);
    expect(findCbEntry(list, "e8b9be7a")).toBe(list[0]);
    expect(findCbEntry(list, "00000000")).toBeNull();
  });

  it("takes the drawing when there is exactly one, with its description", () => {
    const r = singleDrawing({ stem: `<figure class='image'>${drawing()}</figure><p>What is x?</p>`, answerOptions: [{ content: "<p>72</p>" }] });
    expect(r.kind).toBe("drawing");
    if (r.kind === "drawing") {
      expect(r.svg.startsWith("<svg")).toBe(true);
      expect(r.description).toBe('A diagram of 2 triangles. "Not to scale"');
    }
  });

  it("leaves harder cases for later instead of guessing", () => {
    expect(singleDrawing({ stem: "<p>No figure</p>" })).toEqual({ kind: "skip", reason: "no drawing" });
    expect(singleDrawing({ stimulus: drawing(), stem: drawing() })).toEqual({ kind: "skip", reason: "several drawings" });
    expect(singleDrawing({ stimulus: `<table><tr><td>1</td></tr></table>${drawing()}` })).toEqual({ kind: "skip", reason: "a table" });
    expect(singleDrawing({ stem: drawing(), answerOptions: [{ content: drawing() }] })).toEqual({ kind: "skip", reason: "pictures in the answer choices" });
  });
});

describe("making a drawing safe to store", () => {
  it("removes anything that could run or load something", () => {
    const dirty = drawing(`<script>alert(1)</script><a href="https://evil.example"><circle r="3" onclick="x()" onload='y()'/></a><foreignObject><div>hi</div></foreignObject><use href="#ok"/><image xlink:href="https://evil.example/a.png"/>`);
    const clean = cleanSvg(dirty) ?? "";
    expect(clean).not.toMatch(/script|onclick|onload|foreignObject|evil\.example/i);
    expect(clean).toContain('href="#ok"');
    expect(clean).toContain("<polygon");
  });

  it("gives a drawing its size from its view box when it has none, and refuses what isn't a drawing", () => {
    const noSize = `<svg viewBox="0 0 120 80">${shape}</svg>`;
    const fixed = cleanSvg(noSize) ?? "";
    expect(fixed).toContain('width="120"');
    expect(fixed).toContain('height="80"');
    expect(fixed).toContain('xmlns="http://www.w3.org/2000/svg"');
    const points = `<svg height="275.22pt" viewBox="0 0 286.56 275.22" width="286.56pt" xmlns="http://www.w3.org/2000/svg">${shape}</svg>`;
    expect(cleanSvg(points)).toContain('width="286.56pt"');
    expect(cleanSvg("<p>not a drawing</p>")).toBeNull();
    expect(cleanSvg(`<svg>${shape}</svg>`)).toBeNull();
    expect(cleanSvg(`<svg width="10" height="10"></svg>`)).toBeNull();
  });
});

describe("words inside a drawing", () => {
  it("get fonts every device has, after the ones College Board names", () => {
    const a = withSafeFonts(`<text style="font-family: Noto Serif; font-size: 15px;" x="0">2</text>`);
    expect(a).toBe(`<text style="font-family: ${DRAWING_FONTS}; font-size: 15px;" x="0">2</text>`);
    const b = withSafeFonts(`<text font-size="19.84" font-family="Crimson Text">0</text>`);
    expect(b).toBe(`<text font-size="19.84" font-family="${DRAWING_FONTS}">0</text>`);
    expect(withSafeFonts(`<text font-family="sans-serif">x</text>`)).toBe(`<text font-family="sans-serif">x</text>`);
  });
});
