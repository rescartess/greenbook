import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A glass card (backdrop-filter) traps position: fixed layers inside it, so a screen that covers the window
 * must be drawn on document.body. These are exam screens that already are the whole page, or decoration
 * mounted outside every card.
 */
const WHOLE_PAGE = ["core/question/ExamParts.tsx", "core/shell/stickers.tsx", "core/shell/winter.tsx", "core/shell/strawberry.tsx", "core/shell/midnight.tsx"];

const files = ["app", "core", "features"].flatMap((dir) =>
  (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx")).map((f) => join(dir, f)),
);

describe("layers that cover the window", () => {
  const covering = files.filter((f) => /\bfixed inset-0\b/.test(readFileSync(f, "utf8")) && !WHOLE_PAGE.includes(f));

  it("finds the review screen and the enlarged picture", () => {
    expect(covering).toEqual(expect.arrayContaining(["core/question/ReviewScreen.tsx", "core/question/QuestionPicture.tsx"]));
  });

  it.each(covering)("%s is drawn on document.body", (file) => {
    expect(readFileSync(file, "utf8")).toMatch(/createPortal\([\s\S]*document\.body/);
  });
});
