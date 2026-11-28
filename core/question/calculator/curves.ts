import type { Graphable } from "./model";

/**
 * Turns graphs into lines on the visible part of the plane, and finds the points worth clicking:
 * where graphs cross each other or the axes, and the highest and lowest points of a curve.
 */

export type View = { xmin: number; xmax: number; ymin: number; ymax: number };
export type Pt = [number, number];
/** A list of connected points (in plane coordinates). */
export type Line = Pt[];

export type Poi = { x: number; y: number; kind: "intercept" | "intersection" | "max" | "min" };

/** Samples y = f(x) across the view; breaks the line at gaps and jumps (like tan x or 1/x). */
export function sampleFx(f: (x: number) => number, view: View, widthPx: number): Line[] {
  const n = Math.max(400, Math.round(widthPx * 1.5));
  const dx = (view.xmax - view.xmin) / n;
  const tall = view.ymax - view.ymin;
  const lines: Line[] = [];
  let cur: Line = [];
  let prev: Pt | null = null;
  for (let i = 0; i <= n; i++) {
    const x = view.xmin + i * dx;
    const y = f(x);
    if (!Number.isFinite(y)) {
      if (cur.length > 1) lines.push(cur);
      cur = [];
      prev = null;
      continue;
    }
    if (prev && Math.abs(y - prev[1]) > tall * 0.5) {
      // A big jump: a real steep part, or a break (asymptote)? Look in between.
      const ym = f((x + prev[0]) / 2);
      const lo = Math.min(prev[1], y), hi = Math.max(prev[1], y);
      if (!Number.isFinite(ym) || ym < lo - tall * 0.1 || ym > hi + tall * 0.1) {
        if (cur.length > 1) lines.push(cur);
        cur = [];
      }
    }
    cur.push([x, y]);
    prev = [x, y];
  }
  if (cur.length > 1) lines.push(cur);
  else if (cur.length === 1) lines.push([cur[0], cur[0]]);
  return lines;
}

/** Samples x = f(y) (lines like x = 4, or x = y²). */
export function sampleFy(f: (y: number) => number, view: View, heightPx: number): Line[] {
  const swapped: View = { xmin: view.ymin, xmax: view.ymax, ymin: view.xmin, ymax: view.xmax };
  return sampleFx(f, swapped, heightPx).map((l) => l.map(([y, x]) => [x, y] as Pt));
}

/** Draws F(x, y) = 0 with marching squares on a grid of `cell` pixels. */
export function contour(F: (x: number, y: number) => number, view: View, widthPx: number, heightPx: number, cell = 3): [Pt, Pt][] {
  const nx = Math.ceil(widthPx / cell), ny = Math.ceil(heightPx / cell);
  const sx = (view.xmax - view.xmin) / nx, sy = (view.ymax - view.ymin) / ny;
  const vals = new Float64Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) vals[j * (nx + 1) + i] = F(view.xmin + i * sx, view.ymin + j * sy);
  const segs: [Pt, Pt][] = [];
  const at = (i: number, j: number) => vals[j * (nx + 1) + i];
  const edge = (x0: number, y0: number, v0: number, x1: number, y1: number, v1: number): Pt => {
    const t = v0 / (v0 - v1);
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      if (![a, b, c, d].every(Number.isFinite)) continue;
      const x0 = view.xmin + i * sx, y0 = view.ymin + j * sy, x1 = x0 + sx, y1 = y0 + sy;
      const pts: Pt[] = [];
      if (a > 0 !== b > 0) pts.push(edge(x0, y0, a, x1, y0, b));
      if (b > 0 !== c > 0) pts.push(edge(x1, y0, b, x1, y1, c));
      if (c > 0 !== d > 0) pts.push(edge(x1, y1, c, x0, y1, d));
      if (d > 0 !== a > 0) pts.push(edge(x0, y1, d, x0, y0, a));
      // Skip false lines across a jump (like 1/x crossing between −∞ and +∞)
      const big = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
      const mid = F(x0 + sx / 2, y0 + sy / 2);
      if (Number.isFinite(mid) && big > 1e6 && Math.abs(mid) > big * 0.5) continue;
      if (pts.length === 2) segs.push([pts[0], pts[1]]);
      else if (pts.length === 4) {
        const centerPos = mid > 0 === a > 0;
        if (centerPos) {
          segs.push([pts[0], pts[1]], [pts[2], pts[3]]);
        } else {
          segs.push([pts[0], pts[3]], [pts[1], pts[2]]);
        }
      }
    }
  }
  return segs;
}

// ---------------------------------------------------------------- points of interest

/** G(x, y) = 0 form of a graph, used to sharpen crossings. */
function implicitOf(g: Graphable): ((x: number, y: number) => number) | null {
  if (g.type === "fx") return (x, y) => y - g.f(x);
  if (g.type === "fy") return (x, y) => x - g.f(y);
  if (g.type === "implicit") return g.F;
  return null;
}

function bisect(h: (x: number) => number, a: number, b: number): number | null {
  let fa = h(a), fb = h(b);
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
  if (fa === 0) return a;
  if (fb === 0) return b;
  if (fa > 0 === fb > 0) return null;
  for (let k = 0; k < 200; k++) {
    const m = (a + b) / 2;
    const fm = h(m);
    if (!Number.isFinite(fm)) return null;
    if (fm === 0 || b - a < 1e-14 * Math.max(1, Math.abs(m))) return m;
    if (fm > 0 === fa > 0) {
      a = m;
      fa = fm;
    } else {
      b = m;
      fb = fm;
    }
  }
  return (a + b) / 2;
}

function golden(h: (x: number) => number, a: number, b: number): number {
  const r = (Math.sqrt(5) - 1) / 2;
  let c = b - r * (b - a), d = a + r * (b - a);
  for (let k = 0; k < 120 && Math.abs(b - a) > 1e-13 * Math.max(1, Math.abs(a)); k++) {
    if (h(c) < h(d)) b = d;
    else a = c;
    c = b - r * (b - a);
    d = a + r * (b - a);
  }
  return (a + b) / 2;
}

/** Roots of h on [a, b] by sign changes, plus touching roots (like x² at 0). */
function roots(h: (x: number) => number, a: number, b: number, n = 2000): number[] {
  const out: number[] = [];
  const dx = (b - a) / n;
  let px = a, pv = h(a);
  for (let i = 1; i <= n; i++) {
    const x = a + i * dx, v = h(x);
    if (Number.isFinite(pv) && Number.isFinite(v)) {
      if (pv === 0) out.push(px);
      else if (pv > 0 !== v > 0) {
        const r = bisect(h, px, x);
        // A sign change across a jump (like 1/x) is not a root.
        if (r !== null && Math.abs(h(r)) < 1e-6 * (1 + Math.abs(pv) + Math.abs(v))) out.push(r);
      }
    }
    px = x;
    pv = v;
  }
  // touching roots: |h| has a local minimum ≈ 0 without a sign change
  for (let i = 1; i < n; i++) {
    const x0 = a + (i - 1) * dx, x1 = a + i * dx, x2 = a + (i + 1) * dx;
    const v0 = Math.abs(h(x0)), v1 = Math.abs(h(x1)), v2 = Math.abs(h(x2));
    if (v1 <= v0 && v1 < v2 && v1 < 1e-3 * (b - a)) {
      const m = golden((x) => Math.abs(h(x)), x0, x2);
      if (Math.abs(h(m)) < 1e-9 && !out.some((r) => Math.abs(r - m) < dx)) out.push(m);
    }
  }
  return out.sort((u, v) => u - v);
}

function extrema(f: (x: number) => number, a: number, b: number, n = 2000): Poi[] {
  const out: Poi[] = [];
  const dx = (b - a) / n;
  for (let i = 1; i < n; i++) {
    const x0 = a + (i - 1) * dx, x1 = a + i * dx, x2 = a + (i + 1) * dx;
    const v0 = f(x0), v1 = f(x1), v2 = f(x2);
    if (![v0, v1, v2].every(Number.isFinite)) continue;
    if (v1 > v0 && v1 >= v2) {
      const x = golden((t) => -f(t), x0, x2);
      out.push({ x, y: f(x), kind: "max" });
    } else if (v1 < v0 && v1 <= v2) {
      const x = golden(f, x0, x2);
      out.push({ x, y: f(x), kind: "min" });
    }
  }
  return out;
}

/** Newton's method on the system G1 = 0, G2 = 0, from a rough crossing. */
function sharpen(G1: (x: number, y: number) => number, G2: (x: number, y: number) => number, p: Pt): Pt | null {
  let [x, y] = p;
  for (let k = 0; k < 40; k++) {
    const g1 = G1(x, y), g2 = G2(x, y);
    if (!Number.isFinite(g1) || !Number.isFinite(g2)) return null;
    if (Math.abs(g1) < 1e-13 && Math.abs(g2) < 1e-13) break;
    const h = 1e-7 * Math.max(1, Math.abs(x), Math.abs(y));
    const a = (G1(x + h, y) - g1) / h, b = (G1(x, y + h) - g1) / h;
    const c = (G2(x + h, y) - g2) / h, d = (G2(x, y + h) - g2) / h;
    const det = a * d - b * c;
    if (!Number.isFinite(det) || Math.abs(det) < 1e-300) return null;
    const dx = (d * g1 - b * g2) / det, dy = (a * g2 - c * g1) / det;
    x -= dx;
    y -= dy;
    if (Math.abs(dx) < 1e-14 * Math.max(1, Math.abs(x)) && Math.abs(dy) < 1e-14 * Math.max(1, Math.abs(y))) break;
  }
  const ok = Math.abs(G1(x, y)) < 1e-7 && Math.abs(G2(x, y)) < 1e-7;
  return ok ? [x, y] : null;
}

function segCross(p1: Pt, p2: Pt, q1: Pt, q2: Pt): Pt | null {
  const d = (p2[0] - p1[0]) * (q2[1] - q1[1]) - (p2[1] - p1[1]) * (q2[0] - q1[0]);
  if (d === 0) return null;
  const t = ((q1[0] - p1[0]) * (q2[1] - q1[1]) - (q1[1] - p1[1]) * (q2[0] - q1[0])) / d;
  const u = ((q1[0] - p1[0]) * (p2[1] - p1[1]) - (q1[1] - p1[1]) * (p2[0] - p1[0])) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])];
}

/** Crossings of two drawn lines, sharpened with Newton's method. */
function crossings(a: [Pt, Pt][], b: [Pt, Pt][], Ga: (x: number, y: number) => number, Gb: (x: number, y: number) => number): Pt[] {
  const out: Pt[] = [];
  // bucket b's segments by x so the search stays fast
  const B = 64;
  let xmin = Infinity, xmax = -Infinity;
  for (const [p, q] of b) {
    xmin = Math.min(xmin, p[0], q[0]);
    xmax = Math.max(xmax, p[0], q[0]);
  }
  if (!Number.isFinite(xmin)) return out;
  const w = (xmax - xmin) / B || 1;
  const buckets: [Pt, Pt][][] = Array.from({ length: B + 1 }, () => []);
  for (const s of b) {
    const i0 = Math.floor((Math.min(s[0][0], s[1][0]) - xmin) / w), i1 = Math.floor((Math.max(s[0][0], s[1][0]) - xmin) / w);
    for (let i = Math.max(0, i0); i <= Math.min(B, i1); i++) buckets[i].push(s);
  }
  for (const [p, q] of a) {
    const i0 = Math.floor((Math.min(p[0], q[0]) - xmin) / w), i1 = Math.floor((Math.max(p[0], q[0]) - xmin) / w);
    for (let i = Math.max(0, i0); i <= Math.min(B, i1); i++) {
      for (const [r, s] of buckets[i]) {
        const c = segCross(p, q, r, s);
        if (!c) continue;
        const sharp = sharpen(Ga, Gb, c);
        if (sharp) out.push(sharp);
      }
    }
  }
  return out;
}

export type Drawn = { graph: Graphable; segs: [Pt, Pt][] };

const toSegs = (lines: Line[]): [Pt, Pt][] => lines.flatMap((l) => l.slice(1).map((p, i) => [l[i], p] as [Pt, Pt]));

/** Lines for one graph in the current view (inequalities: their edge). */
export function draw(g: Graphable, view: View, w: number, h: number): Line[] | [Pt, Pt][] {
  if (g.type === "fx") return sampleFx(g.f, view, w);
  if (g.type === "fy") return sampleFy(g.f, view, h);
  if (g.type === "implicit") return contour(g.F, view, w, h);
  return [];
}
export function segmentsOf(g: Graphable, view: View, w: number, h: number): [Pt, Pt][] {
  if (g.type === "implicit") return contour(g.F, view, w, h);
  return toSegs(draw(g, view, w, h) as Line[]);
}

/**
 * Points worth showing for the selected graph: crossings with the axes and with every other visible
 * graph, and the highest and lowest points of a y = f(x) curve. Only inside the view.
 */
export function pointsOfInterest(sel: Graphable, others: Graphable[], view: View, w: number, h: number): Poi[] {
  const out: Poi[] = [];
  const inView = (p: { x: number; y: number }) => p.x >= view.xmin && p.x <= view.xmax && p.y >= view.ymin && p.y <= view.ymax;
  if (sel.type === "points") return out;
  const G = implicitOf(sel)!;

  if (sel.type === "fx") {
    for (const x of roots(sel.f, view.xmin, view.xmax)) out.push({ x, y: 0, kind: "intercept" });
    if (view.xmin <= 0 && view.xmax >= 0) {
      const y0 = sel.f(0);
      if (Number.isFinite(y0)) out.push({ x: 0, y: y0, kind: "intercept" });
    }
    if (!sel.ineq) out.push(...extrema(sel.f, view.xmin, view.xmax));
    for (const o of others) {
      if (o.type === "fx") {
        for (const x of roots((t) => sel.f(t) - o.f(t), view.xmin, view.xmax)) out.push({ x, y: sel.f(x), kind: "intersection" });
      } else if (o.type === "fy" || o.type === "implicit") {
        for (const [x, y] of crossings(segmentsOf(sel, view, w, h), segmentsOf(o, view, w, h), G, implicitOf(o)!)) out.push({ x, y, kind: "intersection" });
      } else if (o.type === "points") {
        for (const [x, y] of o.pts) if (Math.abs(sel.f(x) - y) < 1e-9 * Math.max(1, Math.abs(y))) out.push({ x, y, kind: "intersection" });
      }
    }
  } else {
    const segs = segmentsOf(sel, view, w, h);
    const xAxis: [Pt, Pt][] = [[[view.xmin, 0], [view.xmax, 0]]];
    const yAxis: [Pt, Pt][] = [[[0, view.ymin], [0, view.ymax]]];
    for (const [x, y] of crossings(segs, xAxis, G, (_x, y) => y)) out.push({ x, y, kind: "intercept" });
    for (const [x, y] of crossings(segs, yAxis, G, (x) => x)) out.push({ x, y, kind: "intercept" });
    for (const o of others) {
      if (o.type === "points") continue;
      for (const [x, y] of crossings(segs, segmentsOf(o, view, w, h), G, implicitOf(o)!)) out.push({ x, y, kind: "intersection" });
    }
  }

  // tidy: snap −0 and tiny values, drop duplicates, keep what's in view
  const clean: Poi[] = [];
  const tol = ((view.xmax - view.xmin) / Math.max(w, 1)) * 0.5;
  for (const p of out) {
    const q = { ...p, x: snap(p.x), y: snap(p.y) };
    if (!Number.isFinite(q.x) || !Number.isFinite(q.y) || !inView(q)) continue;
    if (clean.some((c) => Math.abs(c.x - q.x) < tol && Math.abs(c.y - q.y) < tol)) continue;
    clean.push(q);
  }
  return clean;
}

/** Rounds away floating-point dust: 2.9999999999999996 → 3, 1e-17 → 0. */
export function snap(v: number): number {
  if (Math.abs(v) < 1e-10) return 0;
  const r = Number(v.toPrecision(12));
  return r;
}

/** A coordinate as shown on the graph: up to 4 decimals. */
export function formatCoord(v: number): string {
  const s = (Math.round(v * 1e4) / 1e4).toString();
  return (s === "-0" ? "0" : s).replace(/^-/, "−");
}
