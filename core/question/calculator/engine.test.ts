import { describe, expect, it } from "vitest";
import { analyze, regressionLatex, type Row } from "./model";
import { formatNumber, toFraction } from "./evaluate";

let id = 0;
const expr = (latex: string): Row => ({ id: String(id++), kind: "expr", latex, color: "#000" });
const table = (xs: number[], ys: number[]): Row => ({ id: String(id++), kind: "table", headers: ["x_1", "y_1"], cells: xs.map((x, i) => [String(x), String(ys[i])]), color: "#000" });
const run = (rows: Row[], angle: "rad" | "deg" = "rad") => analyze(rows, angle);
const value = (latex: string, angle: "rad" | "deg" = "rad") => run([expr(latex)], angle)[0].value;
const fxAt = (rows: Row[], row: number, x: number) => {
  const g = run(rows)[row].graphs[0];
  if (!g || g.type !== "fx") throw new Error("not a function graph: " + JSON.stringify(run(rows)[row]));
  return g.f(x);
};

describe("calculator: numbers", () => {
  it("does arithmetic the way MathLive writes it", () => {
    expect(value("2+3\\cdot4")).toBe("14");
    expect(value("\\frac{3}{4}+\\frac{1}{8}")).toBe("0.875");
    expect(value("2^{10}")).toBe("1024");
    expect(value("\\sqrt{144}")).toBe("12");
    expect(value("\\sqrt[3]{-8}")).toBe("−2");
    expect(value("\\left(-8\\right)^{\\frac{1}{3}}")).toBe("−2");
    expect(value("\\left|-5\\right|+|2-7|")).toBe("10");
    expect(value("5!")).toBe("120");
    expect(value("15\\%\\cdot80")).toBe("12");
    expect(value("2\\pi")).toBe(formatNumber(2 * Math.PI));
    expect(value("3\\left(4+1\\right)")).toBe("15");
    expect(value("-3^{2}")).toBe("−9");
    expect(value("\\frac12")).toBe("0.5");
    expect(run([expr("\\operatorname{ans}=4"), expr("\\frac{\\operatorname{\\mathrm{ans}}}{2}")])[1].value).toBe("2");
    expect(value("\\operatorname{\\mathrm{mean}}\\left(\\left[1,2,6\\right]\\right)")).toBe("3");
  });
  it("knows functions, degrees and radians", () => {
    expect(value("\\sin\\left(30\\right)", "deg")).toBe("0.5");
    expect(value("\\cos\\left(\\pi\\right)")).toBe("−1");
    expect(value("\\sin^{-1}\\left(1\\right)", "deg")).toBe("90");
    expect(value("\\log\\left(1000\\right)")).toBe("3");
    expect(value("\\log_{2}\\left(32\\right)")).toBe("5");
    expect(value("\\ln\\left(e^{2}\\right)")).toBe("2");
    expect(value("\\operatorname{nCr}\\left(5,2\\right)")).toBe("10");
  });
  it("does statistics on lists", () => {
    expect(value("\\operatorname{mean}\\left(\\left[2,4,9\\right]\\right)")).toBe("5");
    expect(value("\\operatorname{median}\\left(\\left[5,1,9,3\\right]\\right)")).toBe("4");
    expect(value("\\operatorname{stdev}\\left(\\left[2,4,4,4,5,5,7,9\\right]\\right)")).toBe(formatNumber(2.138089935));
    expect(value("\\operatorname{stdevp}\\left(\\left[2,4,4,4,5,5,7,9\\right]\\right)")).toBe("2");
    expect(value("\\left[1,2,3\\right]\\cdot2")).toBe("[2, 4, 6]");
  });
  it("shows fractions for grid-in answers", () => {
    expect(toFraction(0.375)).toEqual({ n: 3, d: 8 });
    expect(toFraction(2 / 3)).toEqual({ n: 2, d: 3 });
    expect(toFraction(Math.PI)).toBeNull();
    expect(run([expr("\\frac{7}{12}+\\frac{1}{4}")])[0].fraction).toBe("5/6");
  });
});

describe("calculator: definitions and graphs", () => {
  it("defines functions and constants in any order", () => {
    const rows = [expr("f\\left(3\\right)"), expr("f\\left(x\\right)=2x^{2}-a"), expr("a=5")];
    const r = run(rows);
    expect(r[0].value).toBe("13");
    expect(r[2].slider).toEqual({ name: "a", value: 5 });
    expect(fxAt(rows, 1, 2)).toBe(3);
  });
  it("graphs y = ..., x = ..., circles and inequalities", () => {
    const rows = [expr("y=3x-2"), expr("x=4"), expr("\\left(x-1\\right)^{2}+\\left(y+2\\right)^{2}=9"), expr("y<-x+1"), expr("2x+3=y")];
    const r = run(rows);
    expect(r[0].graphs[0].type).toBe("fx");
    expect(r[1].graphs[0].type).toBe("fy");
    const c = r[2].graphs[0];
    expect(c.type === "implicit" && c.F(4, -2)).toBe(0);
    const ineq = r[3].graphs[0];
    expect(ineq.type === "fx" && ineq.ineq).toBe("<");
    expect(fxAt(rows, 4, 1)).toBe(5);
  });
  it("asks for a slider for unknown letters", () => {
    expect(run([expr("y=mx+b")])[0].missing).toEqual(["m", "b"]);
  });
  it("finds the line of best fit like Desmos", () => {
    const rows = [table([1, 2, 3, 4, 5], [2.1, 3.9, 6.2, 7.8, 10.1]), expr("y_{1}\\sim mx_{1}+b")];
    const s = run(rows)[1].stats!;
    const m = s.find((x) => x.label === "m")!.value;
    const b = s.find((x) => x.label === "b")!.value;
    expect(m).toBeCloseTo(1.99, 12);
    expect(b).toBeCloseTo(0.05, 12);
    expect(s.find((x) => x.label === "r")!.value).toBeGreaterThan(0.99);
  });
  it("fits exponential and quadratic models", () => {
    const xs = [0, 1, 2, 3, 4];
    const exp = run([table(xs, xs.map((x) => 3 * 1.5 ** x)), expr("y_{1}\\sim ab^{x_{1}}")])[1].stats!;
    expect(exp.find((x) => x.label === "a")!.value).toBeCloseTo(3, 6);
    expect(exp.find((x) => x.label === "b")!.value).toBeCloseTo(1.5, 6);
    const q = run([table(xs, xs.map((x) => 2 * x * x - 3 * x + 1)), expr("y_{1}\\sim ax_{1}^{2}+bx_{1}+c")])[1].stats!;
    expect(q.map((x) => Number(x.value.toFixed(6)))).toEqual([2, -3, 1, 1]);
  });
  it("plots table points and points typed as (a, b)", () => {
    const r = run([table([1, 2], [3, 4]), expr("\\left(2,5\\right)")]);
    expect(r[0].graphs[0]).toMatchObject({ type: "points", pts: [[1, 3], [2, 4]] });
    expect(r[1].graphs[0]).toMatchObject({ type: "points", pts: [[2, 5]] });
  });
});

import { pointsOfInterest, formatCoord } from "./curves";
describe("calculator: key points", () => {
  const view = { xmin: -10, xmax: 10, ymin: -7, ymax: 7 };
  const graphs = (latexes: string[]) => run(latexes.map(expr)).map((r) => r.graphs[0]);
  const show = (pois: { x: number; y: number; kind: string }[]) => pois.map((p) => `${p.kind} (${formatCoord(p.x)}, ${formatCoord(p.y)})`).sort();

  it("finds intercepts and the vertex of a parabola", () => {
    const [g] = graphs(["y=x^{2}-4"]);
    // the vertex is also the y-intercept: one dot
    expect(show(pointsOfInterest(g, [], view, 600, 420))).toEqual(expect.arrayContaining(["intercept (−2, 0)", "intercept (0, −4)", "intercept (2, 0)"]));
    expect(pointsOfInterest(g, [], view, 600, 420)).toHaveLength(3);
    const [h] = graphs(["y=x^{2}-6x+5"]);
    expect(show(pointsOfInterest(h, [], view, 600, 420))).toContain("min (3, −4)");
  });
  it("finds where two lines cross (a system of equations)", () => {
    const [a, b] = graphs(["y=2x+1", "y=-x+7"]);
    expect(show(pointsOfInterest(a, [b], view, 600, 420))).toContain("intersection (2, 5)");
  });
  it("finds where a line meets a circle, and the circle's x-intercepts", () => {
    const [c, l] = graphs(["x^{2}+y^{2}=25", "y=x+1"]);
    const p = show(pointsOfInterest(c, [l], view, 600, 420));
    expect(p).toEqual(expect.arrayContaining(["intercept (−5, 0)", "intercept (5, 0)", "intersection (3, 4)", "intersection (−4, −3)"]));
  });
  it("doesn't call a jump a root", () => {
    const [g] = graphs(["y=\\frac{1}{x}"]);
    expect(pointsOfInterest(g, [], view, 600, 420).filter((p) => p.kind === "intercept")).toEqual([]);
  });
  it("finds a touching root (double root)", () => {
    const [g] = graphs(["y=\\left(x-3\\right)^{2}"]);
    expect(show(pointsOfInterest(g, [], view, 600, 420))).toContain("intercept (3, 0)");
  });
});

describe("tables (owner request 29 Nov 2026: keypad in cells, lines, Add regression)", () => {
  const tableK = (k: number, xs: number[], ys: number[], extra: Partial<Extract<Row, { kind: "table" }>> = {}): Row => ({
    id: String(id++),
    kind: "table",
    headers: [`x_{${k}}`, `y_{${k}}`],
    cells: xs.map((x, i) => [String(x), String(ys[i])]),
    color: "#000",
    ...extra,
  });
  const stat = (r: ReturnType<typeof run>[number], label: string) => r.stats?.find((s) => s.label === label)?.value;

  it("reads cells typed with the keypad (fractions, negatives) and joins the points when Lines is on", () => {
    const t: Row = { id: "t", kind: "table", headers: ["x_{1}", "y_{1}"], cells: [["\\frac{1}{2}", "-3"], ["2", "4"], ["", ""]], color: "#000", lines: true };
    const g = run([t])[0].graphs[0];
    expect(g).toMatchObject({ type: "points", pts: [[0.5, -3], [2, 4]], lines: true, dots: true });
    const off = run([{ ...t, points: false, lines: false }])[0].graphs;
    expect(off).toHaveLength(0);
  });

  it("Add regression makes rows that fit the line, the parabola and the exponential", () => {
    const xs = [1, 2, 3, 4];
    const lin = run([tableK(1, xs, [2, 4, 5, 8]), expr(regressionLatex(["x_{1}", "y_{1}"], "linear"))])[1];
    expect(stat(lin, "m")).toBeCloseTo(1.9, 9);
    expect(stat(lin, "b")).toBeCloseTo(0, 9);
    expect(stat(lin, "r²")).toBeCloseTo(0.9627, 4);
    expect(lin.graphs[0]?.type).toBe("fx");

    const q = run([tableK(1, xs, xs.map((x) => 2 * x * x - 3 * x + 1)), expr(regressionLatex(["x_{1}", "y_{1}"], "quadratic"))])[1];
    expect([stat(q, "a"), stat(q, "b"), stat(q, "c")].map((v) => Math.round(v! * 1e6) / 1e6)).toEqual([2, -3, 1]);

    const e = run([tableK(1, xs, xs.map((x) => 3 * 1.5 ** x)), expr(regressionLatex(["x_{1}", "y_{1}"], "exponential"))])[1];
    expect(stat(e, "a")).toBeCloseTo(3, 6);
    expect(stat(e, "b")).toBeCloseTo(1.5, 6);
  });

  it("a second table's regression gets its own names, so both work at once", () => {
    const rows = [
      tableK(1, [0, 1, 2], [1, 3, 5]),
      expr(regressionLatex(["x_{1}", "y_{1}"], "linear")),
      tableK(2, [0, 1, 2], [10, 7, 4]),
      expr(regressionLatex(["x_{2}", "y_{2}"], "linear")),
    ];
    expect(regressionLatex(["x_{2}", "y_{2}"], "linear")).toBe("y_{2}\\sim m_{2}x_{2}+b_{2}");
    const r = run(rows);
    expect(stat(r[1], "m")).toBeCloseTo(2, 9);
    expect(r[3].stats?.map((s) => s.label)).toContain("m_2");
    expect(r[3].stats?.find((s) => s.label === "m_2")?.value).toBeCloseTo(-3, 9);
    expect(r[3].error).toBeUndefined();
  });
});

describe("calculator: student test of 1 Dec 2026 (typed fast, like a student)", () => {
  it("reads names that arrive as plain letters", () => {
    expect(value("pi")).toBe(formatNumber(Math.PI));
    expect(value("2pi")).toBe(formatNumber(2 * Math.PI));
    expect(value("mean\\left(1,2,3\\right)")).toBe("2");
    expect(value("sqrt\\left(16\\right)")).toBe("4");
    expect(value("sqrt9")).toBe("3");
    expect(run([expr("y=pix")])[0].graphs[0].type).toBe("fx");
    // ordinary letters stay letters
    expect(run([expr("y=ax")])[0].missing).toEqual(["a"]);
  });
  it("knows the degree sign in either angle mode, and 20% of 50", () => {
    expect(value("\\sin\\left(30^{\\circ}\\right)")).toBe("0.5");
    expect(value("\\sin\\left(30^{\\circ}\\right)", "deg")).toBe("0.5");
    expect(value("20\\%of50")).toBe("10");
    expect(value("20\\%\\operatorname{of}50")).toBe("10");
  });
  it("offers a slider for every unknown letter", () => {
    expect(run([expr("y=mx+b")])[0].missing).toEqual(["m", "b"]);
    expect(run([expr("y=a\\left(x-h\\right)^{2}+k")])[0].missing).toEqual(["a", "h", "k"]);
    expect(run([expr("y=mx+b"), expr("m=2")])[0].missing).toEqual(["b"]);
  });
});
