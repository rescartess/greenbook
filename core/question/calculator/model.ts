import { compile, CONSTANTS, EvalError, formatNumber, formatValue, toFraction, type AngleMode, type Lookup, type Val } from "./evaluate";
import { BUILTINS, definedFunctionName, ParseError, parseRow, variablesOf, type Node, type Rel, type Statement } from "./parse";
import { fit, linear } from "./regression";

/**
 * Reads the calculator's rows together (definitions in one row are used by the others, in any order) and
 * says what each row shows: a value, a graph, a slider, a regression, or a short error.
 */

export type ExprRow = { id: string; kind: "expr"; latex: string; color: string; hidden?: boolean };
/** A table: columns named by their headers (x_1, y_1). `points` (default on) and `lines` (joins the points in order) are set from the column's menu. */
export type TableRow = { id: string; kind: "table"; headers: string[]; cells: string[][]; color: string; hidden?: boolean; points?: boolean; lines?: boolean };
export type Row = ExprRow | TableRow;

export type Ineq = "<" | ">" | "<=" | ">=";
export type Graphable =
  /** y = f(x); with ineq, the region y ineq f(x) */
  | { type: "fx"; f: (x: number) => number; ineq?: Ineq }
  /** x = f(y); with ineq, the region x ineq f(y) */
  | { type: "fy"; f: (y: number) => number; ineq?: Ineq }
  /** F(x, y) = 0; with ineq, the region F ineq 0 */
  | { type: "implicit"; F: (x: number, y: number) => number; ineq?: Ineq }
  | { type: "points"; pts: [number, number][]; dots?: boolean; lines?: boolean };

export type RowResult = {
  /** Short message shown under the row (unknown name, not finished...). */
  error?: string;
  /** "= 12.5" for rows that are just a number or a list. */
  value?: string;
  /** The same value as a fraction, when it is one. */
  fraction?: string;
  /** The exact number behind `value`, when it is one number. */
  number?: number;
  graphs: Graphable[];
  /** `a = 3`: a slider for a. */
  slider?: { name: string; value: number };
  /** Regression results, one line each ("m = 2.5", "r² = 0.98"). */
  stats?: { label: string; value: number }[];
  /** Names that need a slider before the row can be drawn. */
  missing?: string[];
};

const XY = new Set(["x", "y"]);

function isVar(n: Node, name?: string): n is { t: "var"; name: string } {
  return n.t === "var" && (name === undefined || n.name === name);
}
function plainNumber(n: Node): number | null {
  if (n.t === "num") return n.v;
  if (n.t === "neg" && n.a.t === "num") return -n.a.v;
  return null;
}
const flip: Record<Ineq, Ineq> = { "<": ">", ">": "<", "<=": ">=", ">=": "<=" };

export function analyze(rows: Row[], angle: AngleMode): RowResult[] {
  const results: RowResult[] = rows.map(() => ({ graphs: [] }));

  // 1. Every user function name first, so `f(x)` reads as a call everywhere.
  const fnNames = new Set<string>();
  rows.forEach((r) => {
    if (r.kind === "expr") {
      const d = definedFunctionName(r.latex);
      if (d && !BUILTINS.has(d.name)) fnNames.add(d.name);
    }
  });

  // 2. Read every row.
  const parsed: (Statement | null)[] = rows.map((r, i) => {
    if (r.kind !== "expr") return null;
    if (!r.latex.trim()) return null;
    try {
      return parseRow(r.latex, fnNames);
    } catch (e) {
      results[i].error = e instanceof ParseError && /incomplete|expected|empty/.test(e.message) ? "" : "Can’t read this yet";
      return null;
    }
  });

  // 3. What each row defines.
  const consts = new Map<string, { row: number; node: Node }>();
  const fns = new Map<string, { row: number; params: string[]; body: Node }>();
  const lists = new Map<string, { row: number; values: number[] }>();
  const regParams = new Map<string, { row: number; index: number }>();
  const twice = new Set<string>();
  const claim = (name: string) => {
    if (consts.has(name) || fns.has(name) || lists.has(name) || regParams.has(name)) twice.add(name);
  };

  parsed.forEach((s, i) => {
    if (!s || s.rel !== "=" || !s.rhs) return;
    if (s.lhs.t === "call" && fnNames.has(s.lhs.name) && s.lhs.args.every((a) => a.t === "var")) {
      claim(s.lhs.name);
      fns.set(s.lhs.name, { row: i, params: s.lhs.args.map((a) => (a as { name: string }).name), body: s.rhs });
      return;
    }
    if (isVar(s.lhs) && !XY.has(s.lhs.name) && !(s.lhs.name in CONSTANTS)) {
      const used = variablesOf(s.rhs);
      if (!used.has("x") && !used.has("y") && !used.has(s.lhs.name)) {
        claim(s.lhs.name);
        consts.set(s.lhs.name, { row: i, node: s.rhs });
      }
    }
  });

  // Table columns are lists named by their header (x_1, y_1, ...).
  const numberLook = (): Lookup | null => null;
  rows.forEach((r, i) => {
    if (r.kind !== "table") return;
    r.headers.forEach((h, c) => {
      let name: string;
      try {
        const s = parseRow(h);
        if (s.rel || !isVar(s.lhs)) return;
        name = s.lhs.name;
      } catch {
        return;
      }
      const values: number[] = [];
      for (const row of r.cells) {
        const cell = (row[c] ?? "").trim();
        if (!cell) continue;
        try {
          const v = compile(parseRow(cell).lhs, numberLook, angle)([]);
          if (typeof v === "number" && Number.isFinite(v)) values.push(v);
        } catch {
          // a cell that isn't a number is skipped
        }
      }
      claim(name);
      lists.set(name, { row: i, values });
    });
  });

  // Regression parameters: names on the right of `~` that nothing else defines.
  const regInfo = new Map<number, { params: string[] }>();
  parsed.forEach((s, i) => {
    if (!s || s.rel !== "~" || !s.rhs) return;
    const params = [...variablesOf(s.rhs)].filter(
      (n) => !consts.has(n) && !lists.has(n) && !fns.has(n) && !(n in CONSTANTS) && !XY.has(n),
    );
    params.forEach((p, k) => {
      claim(p);
      regParams.set(p, { row: i, index: k });
    });
    regInfo.set(i, { params });
  });

  // 4. Looking names up (lazily, with cycle checks).
  const cache = new Map<string, Val>();
  const visiting = new Set<string>();
  const fnCache = new Map<string, (args: number[]) => Val>();
  const regCache = new Map<number, number[] | null>();

  const valueOf = (name: string): Val | null => {
    if (cache.has(name)) return cache.get(name)!;
    if (twice.has(name)) throw new EvalError(`${name} is defined twice`);
    if (lists.has(name)) return lists.get(name)!.values;
    const reg = regParams.get(name);
    if (reg) {
      const p = regression(reg.row);
      if (!p) throw new EvalError("The regression can’t be found");
      return p[reg.index];
    }
    const d = consts.get(name);
    if (!d) return null;
    if (visiting.has(name)) throw new EvalError(`${name} depends on itself`);
    visiting.add(name);
    try {
      const v = compile(d.node, (n) => lookup(n, []), angle)([]);
      cache.set(name, v);
      return v;
    } finally {
      visiting.delete(name);
    }
  };

  const lookup = (name: string, params: string[]): Lookup | null => {
    const k = params.indexOf(name);
    if (k >= 0) return { kind: "param", index: k };
    const fd = fns.get(name);
    if (fd) {
      if (twice.has(name)) throw new EvalError(`${name} is defined twice`);
      let call = fnCache.get(name);
      if (!call) {
        if (visiting.has(`fn:${name}`)) throw new EvalError(`${name} depends on itself`);
        visiting.add(`fn:${name}`);
        try {
          const body = compile(fd.body, (n) => lookup(n, fd.params), angle);
          call = (args) => body(args);
          fnCache.set(name, call);
        } finally {
          visiting.delete(`fn:${name}`);
        }
      }
      return { kind: "fn", params: fd.params.length, call };
    }
    if (XY.has(name)) return null;
    const v = valueOf(name);
    return v === null ? null : { kind: "value", value: v };
  };

  // Fit a regression row once; returns its parameter values.
  function regression(row: number): number[] | null {
    if (regCache.has(row)) return regCache.get(row)!;
    regCache.set(row, null); // guards against loops
    const s = parsed[row]!;
    const { params } = regInfo.get(row)!;
    const ysVal = compile(s.lhs, (n) => lookup(n, []), angle)([]);
    if (!Array.isArray(ysVal) || ysVal.length < 2) throw new EvalError("Put a list (like y_1) on the left");
    const ys = ysVal;
    const model = compile(s.rhs!, (n) => lookup(n, params), angle);
    const predict = (p: number[]) => {
      const v = model(p);
      return Array.isArray(v) ? v : ys.map(() => v);
    };
    const n = params.length;
    const starts: number[][] = [new Array(n).fill(1), new Array(n).fill(0), new Array(n).fill(0.5), new Array(n).fill(-1)];
    const listVar = [...variablesOf(s.rhs!)].find((v) => lists.has(v));
    if (listVar && n === 2 && ys.every((y) => y > 0)) {
      const l = linear(lists.get(listVar)!.values.slice(0, ys.length), ys.map(Math.log));
      if (l) {
        const a = Math.exp(l.b), b = Math.exp(l.m);
        starts.push([a, b], [b, a], [a, l.m], [l.m, a]);
      }
    }
    const f = n ? fit(predict, ys, n, starts) : null;
    regCache.set(row, f ? f.params : null);
    regFits.set(row, f);
    return f ? f.params : null;
  }
  const regFits = new Map<number, ReturnType<typeof fit>>();

  // 5. Each row's result.
  const compileXY = (node: Node, vars: string[]) => compile(node, (n) => lookup(n, vars), angle);
  const num = (f: (p: number[]) => Val) => (p: number[]) => {
    const v = f(p);
    return typeof v === "number" ? v : NaN;
  };

  rows.forEach((r, i) => {
    const res = results[i];
    if (r.kind === "table") {
      if (r.hidden) return;
      const [hx, hy] = r.headers;
      const xs = lists.get(nameOf(hx) ?? "")?.values;
      const ys = lists.get(nameOf(hy) ?? "")?.values;
      if (xs && ys && (r.points !== false || r.lines))
        res.graphs.push({ type: "points", pts: xs.slice(0, ys.length).map((x, k) => [x, ys[k]] as [number, number]), dots: r.points !== false, lines: r.lines === true });
      return;
    }
    const s = parsed[i];
    if (!s) return;
    try {
      describe(s, i, res, r.hidden === true);
    } catch (e) {
      if (e instanceof EvalError) {
        res.error = e.missing ? "" : e.message;
        if (e.missing && !XY.has(e.missing)) {
          // every letter that needs a slider, in the order typed ("y=mx+b": m and b), like Desmos
          const own = definedFunctionName(r.latex);
          const unknown = [...variablesOf(s.lhs), ...(s.rhs ? variablesOf(s.rhs) : [])].filter(
            (n) => !consts.has(n) && !lists.has(n) && !fns.has(n) && !regParams.has(n) && !(n in CONSTANTS) && !XY.has(n) && !own?.params.includes(n),
          );
          res.missing = [...new Set([e.missing, ...unknown])];
        }
        else if (e.missing) res.error = "Can’t graph this";
      } else res.error = "Can’t work this out";
      res.graphs = [];
    }
  });

  function describe(s: Statement, i: number, res: RowResult, hidden: boolean) {
    const add = (g: Graphable) => {
      if (!hidden) res.graphs.push(g);
    };
    const vars = (n: Node) => variablesOf(n);

    if (s.rel === "~") {
      const params = regression(i);
      const f = regFits.get(i);
      if (!params || !f) throw new EvalError("Can’t fit this model to the data");
      const { params: names } = regInfo.get(i)!;
      res.stats = names.map((n, k) => ({ label: n, value: params[k] }));
      // a straight line also shows r, like Desmos
      const listVar = [...variablesOf(s.rhs!)].find((v) => lists.has(v));
      res.stats.push({ label: "r²", value: f.r2 });
      if (listVar && names.length === 2) {
        const xs = lists.get(listVar)!.values;
        const model = compile(s.rhs!, (n) => (n === listVar ? { kind: "param", index: 0 } : lookup(n, [])), angle);
        const pts = xs.map((x) => model([x]) as number);
        const l = linear(xs, pts);
        const straight = l && xs.every((x, k) => Math.abs(l.m * x + l.b - pts[k]) < 1e-9 * Math.max(1, Math.abs(pts[k])));
        if (straight && l) res.stats.push({ label: "r", value: Math.sign(l.m) * Math.sqrt(Math.max(0, f.r2)) });
      }
      if (listVar) {
        const g = compile(s.rhs!, (n) => (n === listVar ? { kind: "param", index: 0 } : lookup(n, [])), angle);
        add({ type: "fx", f: (x) => num(g)([x]) });
      }
      return;
    }

    if (s.rel === null) {
      const n = s.lhs;
      if (n.t === "point") {
        const fx = compileXY(n.x, []), fy = compileXY(n.y, []);
        const xv = fx([]), yv = fy([]);
        const pts: [number, number][] = [];
        if (Array.isArray(xv) || Array.isArray(yv)) {
          const xs = Array.isArray(xv) ? xv : [xv], ys = Array.isArray(yv) ? yv : [yv];
          const len = Array.isArray(xv) && Array.isArray(yv) ? Math.min(xs.length, ys.length) : Math.max(xs.length, ys.length);
          for (let k = 0; k < len; k++) pts.push([xs[Math.min(k, xs.length - 1)], ys[Math.min(k, ys.length - 1)]]);
        } else pts.push([xv, yv]);
        add({ type: "points", pts });
        return;
      }
      const v = vars(n);
      if (v.has("y")) throw new EvalError("Can’t graph this", "y");
      if (v.has("x")) {
        const f = compileXY(n, ["x"]);
        add({ type: "fx", f: (x) => num(f)([x]) });
        return;
      }
      const val = compileXY(n, [])([]);
      res.value = formatValue(val);
      if (typeof val === "number") {
        res.number = val;
        const fr = toFraction(val);
        if (fr) res.fraction = `${fr.n}/${fr.d}`;
      }
      return;
    }

    const lhs = s.lhs, rhs = s.rhs!;
    const rel = s.rel as Exclude<Rel, "~">;

    // Definitions made in step 3
    if (rel === "=" && lhs.t === "call" && fns.get(lhs.name)?.row === i) {
      const fd = fns.get(lhs.name)!;
      lookup(lhs.name, []); // compiles it, so errors show on this row
      if (fd.params.length === 1) {
        const call = (lookup(lhs.name, []) as { call: (a: number[]) => Val }).call;
        add({ type: "fx", f: (x) => num((p) => call(p))([x]) });
      }
      return;
    }
    if (rel === "=" && isVar(lhs) && consts.get(lhs.name)?.row === i) {
      const v = valueOf(lhs.name)!;
      const pn = plainNumber(rhs);
      if (pn !== null) res.slider = { name: lhs.name, value: pn };
      else res.value = formatValue(v);
      return;
    }

    const lv = vars(lhs), rv = vars(rhs);
    const ineq = rel === "=" ? undefined : (rel as Ineq);
    // y = f(x)
    if (isVar(lhs, "y") && !rv.has("y")) {
      const f = compileXY(rhs, ["x"]);
      add({ type: "fx", f: (x) => num(f)([x]), ineq });
      return;
    }
    if (isVar(rhs, "y") && !lv.has("y")) {
      const f = compileXY(lhs, ["x"]);
      add({ type: "fx", f: (x) => num(f)([x]), ineq: ineq && flip[ineq] });
      return;
    }
    // x = f(y)
    if (isVar(lhs, "x") && !rv.has("x")) {
      const f = compileXY(rhs, ["y"]);
      add({ type: "fy", f: (y) => num(f)([y]), ineq });
      return;
    }
    if (isVar(rhs, "x") && !lv.has("x")) {
      const f = compileXY(lhs, ["y"]);
      add({ type: "fy", f: (y) => num(f)([y]), ineq: ineq && flip[ineq] });
      return;
    }
    if (lv.has("x") || lv.has("y") || rv.has("x") || rv.has("y")) {
      const a = compileXY(lhs, ["x", "y"]), b = compileXY(rhs, ["x", "y"]);
      add({ type: "implicit", F: (x, y) => num(a)([x, y]) - num(b)([x, y]), ineq });
      return;
    }
    // 2+3=5, or a second `a = ...`
    if (isVar(lhs) && twice.has(lhs.name)) throw new EvalError(`${lhs.name} is defined twice`);
    const l = compileXY(lhs, [])([]), r = compileXY(rhs, [])([]);
    if (typeof l === "number" && typeof r === "number") {
      const ok = rel === "=" ? Math.abs(l - r) < 1e-9 * Math.max(1, Math.abs(l)) : rel === "<" ? l < r : rel === ">" ? l > r : rel === "<=" ? l <= r : l >= r;
      res.value = ok ? "true" : "false";
    }
  }

  return results;
}

function nameOf(latex: string | undefined): string | null {
  if (!latex) return null;
  try {
    const s = parseRow(latex);
    return !s.rel && s.lhs.t === "var" ? s.lhs.name : null;
  } catch {
    return null;
  }
}

export { formatNumber };

export type RegressionKind = "linear" | "quadratic" | "exponential";

/**
 * The row "Add regression" puts under a table, like the testing calculator's button: y₁ ~ mx₁ + b and so on.
 * Tables after the first get their own parameter names (m₂, b₂) so two regressions don't clash.
 */
export function regressionLatex(headers: string[], kind: RegressionKind): string {
  const [x, y] = headers;
  const k = /_\{?(\d+)\}?$/.exec(x)?.[1];
  const p = (name: string) => (k && k !== "1" ? `${name}_{${k}}` : name);
  if (kind === "quadratic") return `${y}\\sim ${p("a")}${x}^{2}+${p("b")}${x}+${p("c")}`;
  if (kind === "exponential") return `${y}\\sim ${p("a")}\\cdot ${p("b")}^{${x}}`;
  return `${y}\\sim ${p("m")}${x}+${p("b")}`;
}
