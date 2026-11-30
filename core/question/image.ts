import { SUPABASE_URL } from "@/core/config/supabase";

/** Storage bucket for question pictures (tables and graphs). Admins upload; anyone signed in can view. */
export const QUESTION_IMAGE_BUCKET = "question-images";

/** The public web address of a question picture stored as `image_path` (e.g. "dovudprep/ii/130.webp"). */
export function questionImageUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${SUPABASE_URL}/storage/v1/object/public/${QUESTION_IMAGE_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

/**
 * How many picture pixels make one screen pixel, per source of pictures.
 *
 * The pictures are crops from PDFs made at different sharpness: the same 12 px label is 15 pixels
 * tall in one set and 32 in another. Stretching every picture to the column width (as the site did
 * until 30 Nov 2026) made small figures blurry and their labels huge. Telling the browser each
 * picture's density shows it at its natural size with labels about as tall as the question's text,
 * and sharp on high-resolution screens. Measured 30 Nov 2026 on five pictures per set (height of the
 * letters and digits in the picture, divided by 12.5).
 * The longest matching start of the path wins. Vector drawings (.svg) carry their own size.
 */
const PICTURE_DENSITY: [prefix: string, density: number][] = [
  ["dovudprep/", 1.6],
  ["sqb/", 1.7],
  ["sqb-2026-11/", 1.7],
  ["sqb-math/", 1.3],
  ["math-books/hard-", 1.7],
  ["math-books/mathbook-", 2.1],
  ["full-tests/2024-06/", 1.8],
  ["full-tests/2024-08/", 1.8],
  ["full-tests/2025-03/", 1.8],
  ["full-tests/2025-05/", 2],
  ["full-tests/2025-06/", 2],
  ["full-tests/2025-08/", 1.7],
  ["full-tests/2025-09/", 1.8],
  ["full-tests/2025-10/", 2],
  ["full-tests/2025-11/", 2.3],
  ["full-tests/2025-12/", 1.7],
  ["full-tests/2026-05/", 1.5],
  ["full-tests/2026-06/", 2.6],
  ["full-tests/2026-08/", 1.2],
  ["full-tests/2026-09/", 1.6],
  ["full-tests/2026-10/", 1.7],
  ["full-tests/2026-11/", 1.4],
  ["full-tests/", 1.8],
];

/** Density for a stored picture path; 1.7 (the usual value) for a set that was never measured, 1 for vector drawings. */
export function questionImageDensity(path: string): number {
  if (/\.svg$/i.test(path)) return 1;
  let best: [string, number] | null = null;
  for (const entry of PICTURE_DENSITY) {
    if (path.startsWith(entry[0]) && (!best || entry[0].length > best[0].length)) best = entry;
  }
  return best ? best[1] : 1.7;
}
