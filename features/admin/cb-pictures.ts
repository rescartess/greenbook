/**
 * College Board's own drawings for our SQB questions (pictures plan, step 2; owner approved 30 Nov 2026).
 *
 * Our SQB pictures are crops cut from PDFs and are named by the first 8 characters of College Board's
 * question id ("sqb-math/bd7f6e30.png"). College Board's question bank holds the same figures as vector
 * drawings (SVG) inside each question's HTML. This file finds the drawing for a picture and makes it safe
 * to store. Plain functions, no network: `PicturesPanel` does the fetching and saving.
 */

/** The parts of a College Board question we read. */
export type CbQuestion = { stimulus?: string | null; stem?: string | null; answerOptions?: { content?: string | null }[] | null };

/** One line of College Board's question list. */
export type CbListEntry = { external_id?: string | null; questionId?: string | null; ibn?: string | null };

/** The 8-character id in one of our SQB picture paths, or null for any other picture. */
export function cbStem(imagePath: string): string | null {
  const m = /^(?:sqb-math|sqb-2026-11)\/([0-9a-f]{8})\.(?:png|webp)$/.exec(imagePath);
  return m ? m[1] : null;
}

/** The list entry a stem belongs to: newer questions carry it at the start of `external_id`, older ones as `questionId`. */
export function findCbEntry(list: CbListEntry[], stem: string): CbListEntry | null {
  return list.find((q) => q.external_id?.startsWith(`${stem}-`) || q.questionId === stem) ?? null;
}

export type DrawingResult =
  | { kind: "drawing"; svg: string; description: string | null }
  /** Why this question is left for a later step (kept as its current picture). */
  | { kind: "skip"; reason: "no drawing" | "several drawings" | "a table" | "pictures in the answer choices" };

const count = (html: string, tag: string) => (html.match(new RegExp(`<${tag}[\\s>]`, "gi")) ?? []).length;

/**
 * The question's drawing, when the case is simple: exactly one drawing in the passage and question
 * together, no table beside it, and nothing drawn inside the answer choices.
 */
export function singleDrawing(question: CbQuestion): DrawingResult {
  const body = `${question.stimulus ?? ""}${question.stem ?? ""}`;
  const choices = (question.answerOptions ?? []).map((o) => o.content ?? "").join("");
  if (count(choices, "svg") > 0 || count(choices, "table") > 0 || count(choices, "img") > 0) {
    return { kind: "skip", reason: "pictures in the answer choices" };
  }
  if (count(body, "table") > 0) return { kind: "skip", reason: "a table" };
  const drawings = body.match(/<svg[\s\S]*?<\/svg>/gi) ?? [];
  if (drawings.length === 0) return { kind: "skip", reason: "no drawing" };
  if (drawings.length > 1) return { kind: "skip", reason: "several drawings" };
  const raw = drawings[0] ?? "";
  const svg = cleanSvg(raw);
  if (!svg) return { kind: "skip", reason: "no drawing" };
  const label = /<svg[^>]*\saria-label="([^"]*)"/i.exec(raw)?.[1];
  return { kind: "drawing", svg, description: label ? decodeEntities(label).trim() || null : null };
}

function decodeEntities(text: string): string {
  return text.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

/**
 * Makes a drawing safe and complete enough to store as a file: nothing that can run or load anything
 * (scripts, event handlers, embedded pages, outside links), and a size the browser can use.
 * Returns null when what is left isn't a usable drawing.
 */
export function cleanSvg(raw: string): string | null {
  let svg = raw.trim();
  if (!/^<svg[\s>]/i.test(svg) || !/<\/svg>$/i.test(svg)) return null;
  svg = svg
    .replace(/<script[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, "")
    .replace(/<(?:iframe|object|embed|audio|video|animate|set)\b[\s\S]*?(?:\/>|<\/(?:iframe|object|embed|audio|video|animate|set)\s*>)/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    // Links may only point inside the drawing itself ("#id").
    .replace(/\s(?:xlink:href|href)\s*=\s*(?:"(?!#)[^"]*"|'(?!#)[^']*')/gi, "")
    .replace(/\sstyle\s*=\s*(?:"[^"]*(?:url\s*\(|expression|javascript:)[^"]*"|'[^']*(?:url\s*\(|expression|javascript:)[^']*')/gi, "");
  if (/<script|javascript:|<foreignObject/i.test(svg)) return null;
  const open = /^<svg[^>]*>/i.exec(svg)?.[0] ?? "";
  let head = open;
  if (!/\sxmlns=/.test(head)) head = head.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  // College Board gives sizes in points ("286.56pt"), pixels or plain numbers; all of those are kept as they are.
  const size = '="[\\d.]+(?:px|pt|pc|mm|cm|in)?"';
  const hasSize = new RegExp(`\\swidth${size}`).test(head) && new RegExp(`\\sheight${size}`).test(head);
  if (!hasSize) {
    const box = /\sviewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/i.exec(head);
    if (!box) return null;
    head = head.replace(/\s(?:width|height)="[^"]*"/g, "").replace(/^<svg/i, `<svg width="${box[1]}" height="${box[2]}"`);
  }
  svg = head + svg.slice(open.length);
  return svg.length > 200 ? svg : null;
}

/**
 * Fonts for the words inside a drawing. A drawing shown as a picture can't use the page's fonts, so the
 * names College Board uses are followed by serif fonts every device has.
 */
export const DRAWING_FONTS = "'Noto Serif', 'Crimson Text', Georgia, 'Times New Roman', serif";

/** Gives the drawing's words fonts that exist on every device (see DRAWING_FONTS). */
export function withSafeFonts(svg: string): string {
  return svg
    .replace(/font-family\s*:\s*(?:Noto Serif|Crimson Text|Crimson)\s*(?=[;"])/g, `font-family: ${DRAWING_FONTS}`)
    .replace(/font-family="(?:Noto Serif|Crimson Text|Crimson)"/g, `font-family="${DRAWING_FONTS}"`);
}

/** Where a College Board drawing is kept in the question-images bucket. */
export function cbDrawingPath(stem: string): string {
  return `cb/${stem}.svg`;
}
