/**
 * The note a WebKit browser sends once about how the home page's black hole was drawn (EventHorizon.tsx,
 * `reportGl`; added 27 Dec 2026 to find out why the owner's Safari showed only black). It holds graphics facts
 * only: the way of drawing, sizes, whether light was drawn, whether the canvas is on show. No name, no account,
 * no address. `glReportLine` turns what arrived into one safe line for the server's log, or nothing.
 */
const KEYS = ["way", "why", "t", "cap", "frames", "ms", "losses", "vw", "vh", "dpr", "calm", "seen", "alpha", "lost", "bw", "bh", "gpu", "glLit", "glErr", "outLit", "css", "box", "voidCss", "top", "err"] as const;

const tidy = (text: string, max: number) => text.replace(/[^\x20-\x7e]/g, " ").slice(0, max);

export function glReportLine(body: string, userAgent: string): string | null {
  if (!body || body.length > 2000) return null;
  let sent: unknown;
  try {
    sent = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof sent !== "object" || sent === null || Array.isArray(sent)) return null;
  const note: Record<string, string | number | boolean> = {};
  for (const key of KEYS) {
    const value = (sent as Record<string, unknown>)[key];
    if (typeof value === "boolean") note[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) note[key] = value;
    else if (typeof value === "string") note[key] = tidy(value, 160);
  }
  if (typeof note.way !== "string") return null;
  note.ua = tidy(userAgent, 220);
  return `gl-report ${JSON.stringify(note)}`;
}
