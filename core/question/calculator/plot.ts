import { draw, formatCoord, type Line, type Poi, type Pt, type View } from "./curves";
import type { Graphable, Ineq } from "./model";

/** Draws the graph paper, every graph and the selected graph's key points onto a canvas. */

/** Shades measured on the testing calculator: minor lines 12% ink, major 40%, axes 90% at 1.5px, curves 2.5px. */
export type Theme = { bg: string; minor: string; major: string; axis: string; label: string; poi: string; tag: string; tagInk: string; tagLine: string; grid?: boolean; numbers?: boolean };
export type Item = { color: string; graphs: Graphable[]; selected: boolean };
export type Drawn = { item: number; graph: Graphable; lines: Line[] | [Pt, Pt][]; implicit: boolean };

/** Grid spacing in plane units: 1, 2 or 5 × a power of ten, about `target` pixels apart. */
export function gridStep(unitsPerPx: number, target = 90): { major: number; minor: number } {
  const raw = unitsPerPx * target;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  const major = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  const minor = major / (major / p === 2 ? 4 : 5);
  return { major, minor };
}

function tickLabel(v: number, step: number): string {
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const s = Math.abs(v) >= 1e6 || (Math.abs(v) < 1e-4 && v !== 0) ? v.toExponential(1) : v.toFixed(Math.min(decimals, 10));
  return s.replace(/^-/, "−");
}

export function render(ctx: CanvasRenderingContext2D, view: View, w: number, h: number, items: Item[], pois: Poi[], tag: { x: number; y: number } | null, theme: Theme): Drawn[] {
  const px = (x: number) => ((x - view.xmin) / (view.xmax - view.xmin)) * w;
  const py = (y: number) => h - ((y - view.ymin) / (view.ymax - view.ymin)) * h;
  const clampY = (v: number) => Math.max(-h * 4, Math.min(h * 5, v));
  const clampX = (v: number) => Math.max(-w * 4, Math.min(w * 5, v));

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);

  // grid
  const { major, minor } = gridStep((view.xmax - view.xmin) / w);
  const lines = (step: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let x = Math.ceil(view.xmin / step) * step; x <= view.xmax; x += step) {
      const X = Math.round(px(x)) + 0.5;
      ctx.moveTo(X, 0);
      ctx.lineTo(X, h);
    }
    for (let y = Math.ceil(view.ymin / step) * step; y <= view.ymax; y += step) {
      const Y = Math.round(py(y)) + 0.5;
      ctx.moveTo(0, Y);
      ctx.lineTo(w, Y);
    }
    ctx.stroke();
  };
  if (theme.grid !== false) {
    lines(minor, theme.minor, 1);
    lines(major, theme.major, 1);
  }

  // axes
  const ax = Math.round(px(0)) + 0.5, ay = Math.round(py(0)) + 0.5;
  ctx.strokeStyle = theme.axis;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (ax >= 0 && ax <= w) {
    ctx.moveTo(ax, 0);
    ctx.lineTo(ax, h);
  }
  if (ay >= 0 && ay <= h) {
    ctx.moveTo(0, ay);
    ctx.lineTo(w, ay);
  }
  ctx.stroke();

  // numbers on the axes (pinned to the edge when an axis is off screen)
  ctx.font = "14px Arial, Helvetica, sans-serif";
  ctx.fillStyle = theme.label;
  const showNumbers = theme.numbers !== false;
  const labelY = Math.min(Math.max(ay + 4, 2), h - 18);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let x = Math.ceil(view.xmin / major) * major; showNumbers && x <= view.xmax; x += major) {
    if (Math.abs(x) < major / 2) continue;
    halo(ctx, tickLabel(x, major), px(x), labelY, theme.bg);
  }
  const labelX = Math.min(Math.max(ax - 6, 30), w - 4);
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let y = Math.ceil(view.ymin / major) * major; showNumbers && y <= view.ymax; y += major) {
    if (Math.abs(y) < major / 2) continue;
    halo(ctx, tickLabel(y, major), labelX, py(y), theme.bg);
  }
  if (showNumbers && ax >= 0 && ax <= w && ay >= 0 && ay <= h) {
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    halo(ctx, "0", ax - 6, ay + 4, theme.bg);
  }

  // graphs: shading first, then lines, then points
  const drawn: Drawn[] = [];
  items.forEach((it, idx) => {
    for (const g of it.graphs) {
      if (g.type === "points") continue;
      const ls = draw(g, view, w, h);
      const implicit = g.type === "implicit";
      drawn.push({ item: idx, graph: g, lines: ls, implicit });
      if (g.ineq) shade(ctx, g, ls, it.color, view, w, h, px, py, clampX, clampY);
    }
  });
  for (const d of drawn) {
    const it = items[d.item];
    const ineq = d.graph.type === "points" ? undefined : d.graph.ineq;
    const strict = !!ineq && !ineq.includes("=");
    ctx.strokeStyle = it.color;
    ctx.lineWidth = it.selected ? 3.5 : 2.5;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.setLineDash(strict ? [8, 6] : []);
    ctx.beginPath();
    if (d.implicit) {
      for (const [a, b] of d.lines as [Pt, Pt][]) {
        ctx.moveTo(px(a[0]), py(a[1]));
        ctx.lineTo(px(b[0]), py(b[1]));
      }
    } else {
      for (const l of d.lines as Line[]) {
        l.forEach(([x, y], k) => (k ? ctx.lineTo(clampX(px(x)), clampY(py(y))) : ctx.moveTo(clampX(px(x)), clampY(py(y)))));
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  items.forEach((it) => {
    for (const g of it.graphs) {
      if (g.type !== "points") continue;
      // a table's "Lines": the points joined in table order
      if (g.lines && g.pts.length > 1) {
        ctx.strokeStyle = it.color;
        ctx.lineWidth = it.selected ? 3.5 : 2.5;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();
        g.pts.forEach(([x, y], k) => (k ? ctx.lineTo(clampX(px(x)), clampY(py(y))) : ctx.moveTo(clampX(px(x)), clampY(py(y)))));
        ctx.stroke();
      }
      if (g.dots !== false) for (const [x, y] of g.pts) dot(ctx, px(x), py(y), it.color, theme.bg, it.selected ? 5.5 : 4.5);
    }
  });

  // key points of the selected graph
  for (const p of pois) dot(ctx, px(p.x), py(p.y), theme.poi, null, 4);

  if (tag) {
    const text = `(${formatCoord(tag.x)}, ${formatCoord(tag.y)})`;
    const X = px(tag.x), Y = py(tag.y);
    dot(ctx, X, Y, theme.poi, null, 4.5);
    ctx.font = "14px Arial, Helvetica, sans-serif";
    const tw = ctx.measureText(text).width + 12;
    let bx = X + 8, by = Y - 30;
    if (bx + tw > w - 4) bx = X - tw - 8;
    if (by < 4) by = Y + 8;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.18)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = theme.tag;
    roundRect(ctx, bx, by, tw, 22, 3);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = theme.tagLine;
    ctx.lineWidth = 1;
    roundRect(ctx, bx + 0.5, by + 0.5, tw - 1, 21, 3);
    ctx.stroke();
    ctx.fillStyle = theme.tagInk;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + 6, by + 11.5);
  }
  return drawn;
}

function halo(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string) {
  // keep the number inside the graph (the testing calculator never cuts "-10" in half)
  const w = ctx.measureText(text).width;
  const W = ctx.canvas.width / (ctx.getTransform().a || 1);
  if (ctx.textAlign === "center") x = Math.min(Math.max(x, w / 2 + 3), W - w / 2 - 3);
  else if (ctx.textAlign === "right") x = Math.max(x, w + 3);
  ctx.save();
  ctx.strokeStyle = bg;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.strokeText(text, x, y);
  ctx.restore();
  ctx.fillText(text, x, y);
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, ring: string | null, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (!ring) return;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = ring;
  ctx.stroke();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const holds = (v: number, ineq: Ineq) => (ineq === "<" || ineq === "<=" ? v < 0 : v > 0);

function shade(
  ctx: CanvasRenderingContext2D,
  g: Graphable,
  ls: Line[] | [Pt, Pt][],
  color: string,
  view: View,
  w: number,
  h: number,
  px: (x: number) => number,
  py: (y: number) => number,
  clampX: (v: number) => number,
  clampY: (v: number) => number,
) {
  if (g.type === "points" || !g.ineq) return;
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = color;
  if (g.type === "fx") {
    const edge = g.ineq.startsWith("<") ? h * 5 : -h * 4;
    for (const l of ls as Line[]) {
      ctx.beginPath();
      ctx.moveTo(px(l[0][0]), edge);
      for (const [x, y] of l) ctx.lineTo(px(x), clampY(py(y)));
      ctx.lineTo(px(l[l.length - 1][0]), edge);
      ctx.closePath();
      ctx.fill();
    }
  } else if (g.type === "fy") {
    const edge = g.ineq.startsWith("<") ? -w * 4 : w * 5;
    for (const l of ls as Line[]) {
      ctx.beginPath();
      ctx.moveTo(edge, py(l[0][1]));
      for (const [x, y] of l) ctx.lineTo(clampX(px(x)), py(y));
      ctx.lineTo(edge, py(l[l.length - 1][1]));
      ctx.closePath();
      ctx.fill();
    }
  } else {
    const cell = 4;
    const sx = (view.xmax - view.xmin) / w, sy = (view.ymax - view.ymin) / h;
    for (let Y = 0; Y < h; Y += cell) {
      for (let X = 0; X < w; X += cell) {
        const v = g.F(view.xmin + (X + cell / 2) * sx, view.ymax - (Y + cell / 2) * sy);
        if (Number.isFinite(v) && holds(v, g.ineq)) ctx.fillRect(X, Y, cell, cell);
      }
    }
  }
  ctx.restore();
}

/** Distance in pixels from a point to the nearest drawn line, for clicking on a curve. */
export function distanceTo(d: Drawn, x: number, y: number, view: View, w: number, h: number): number {
  const px = (v: number) => ((v - view.xmin) / (view.xmax - view.xmin)) * w;
  const py = (v: number) => h - ((v - view.ymin) / (view.ymax - view.ymin)) * h;
  let best = Infinity;
  const seg = (a: Pt, b: Pt) => {
    const ax = px(a[0]), ay = py(a[1]), bx = px(b[0]), by = py(b[1]);
    const dx = bx - ax, dy = by - ay;
    const t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y));
  };
  if (d.implicit) for (const [a, b] of d.lines as [Pt, Pt][]) seg(a, b);
  else for (const l of d.lines as Line[]) for (let k = 1; k < l.length; k++) seg(l[k - 1], l[k]);
  return best;
}
