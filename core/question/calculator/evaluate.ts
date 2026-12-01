import type { Node } from "./parse";

/**
 * Turns a parsed tree into a fast JavaScript function. Values are numbers or lists of numbers; math on a
 * list works item by item (like Desmos), so `[1,2,3]*2` is `[2,4,6]`.
 */

export type Val = number | number[];
export type Fn = (p: number[]) => Val;
export type AngleMode = "rad" | "deg";

/** How a name is looked up while compiling: one of the function's inputs, or a known value. */
export type Lookup =
  | { kind: "param"; index: number }
  | { kind: "value"; value: Val }
  | { kind: "fn"; params: number; call: (args: number[]) => Val };

export class EvalError extends Error {
  constructor(
    message: string,
    public missing?: string,
  ) {
    super(message);
  }
}

export const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };

const isList = (v: Val): v is number[] => Array.isArray(v);

function map1(a: Val, f: (x: number) => number): Val {
  return isList(a) ? a.map(f) : f(a);
}
function map2(a: Val, b: Val, f: (x: number, y: number) => number): Val {
  if (isList(a) && isList(b)) {
    const n = Math.min(a.length, b.length);
    const out = new Array<number>(n);
    for (let i = 0; i < n; i++) out[i] = f(a[i], b[i]);
    return out;
  }
  if (isList(a)) return a.map((x) => f(x, b as number));
  if (isList(b)) return b.map((y) => f(a as number, y));
  return f(a, b);
}

// ---------------------------------------------------------------- math helpers

function gamma(z: number): number {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}
export function factorial(n: number): number {
  if (Number.isInteger(n)) {
    if (n < 0) return NaN;
    if (n > 170) return Infinity;
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }
  return gamma(n + 1);
}
function nCr(n: number, r: number) {
  if (!Number.isInteger(n) || !Number.isInteger(r) || r < 0 || n < 0) return NaN;
  if (r > n) return 0;
  r = Math.min(r, n - r);
  let out = 1;
  for (let i = 1; i <= r; i++) out = (out * (n - r + i)) / i;
  return Math.round(out);
}
function nPr(n: number, r: number) {
  if (!Number.isInteger(n) || !Number.isInteger(r) || r < 0 || n < 0) return NaN;
  if (r > n) return 0;
  let out = 1;
  for (let i = 0; i < r; i++) out *= n - i;
  return out;
}
function gcd2(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a;
}
/** Real cube roots (and other odd roots) of negative numbers, like a calculator: ∛(−8) = −2. */
export function nthRoot(x: number, n: number): number {
  if (x < 0 && Number.isInteger(n) && Math.abs(n) % 2 === 1) return -Math.pow(-x, 1 / n);
  return Math.pow(x, 1 / n);
}
/** Powers that keep real answers for negative bases with odd-denominator fractions: (−8)^(1/3) = −2. */
function pow(a: number, b: number): number {
  if (a < 0 && !Number.isInteger(b)) {
    // b = p/q with odd q?
    for (const q of [3, 5, 7, 9, 11]) {
      const p = b * q;
      if (Math.abs(p - Math.round(p)) < 1e-9) {
        const r = Math.pow(-a, b);
        return Math.round(p) % 2 === 0 ? r : -r;
      }
    }
  }
  return Math.pow(a, b);
}

const flat = (args: Val[]) => args.flatMap((a) => (isList(a) ? a : [a]));
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : NaN);
function median(xs: number[]) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function variance(xs: number[], sample: boolean) {
  const n = xs.length;
  if (n < (sample ? 2 : 1)) return NaN;
  const m = mean(xs);
  return sum(xs.map((x) => (x - m) ** 2)) / (sample ? n - 1 : n);
}

const LIST_FNS: Record<string, (xs: number[]) => number> = {
  mean,
  median,
  stdev: (xs) => Math.sqrt(variance(xs, true)),
  stdevp: (xs) => Math.sqrt(variance(xs, false)),
  var: (xs) => variance(xs, true),
  varp: (xs) => variance(xs, false),
  mad: (xs) => mean(xs.map((x) => Math.abs(x - mean(xs)))),
  min: (xs) => (xs.length ? Math.min(...xs) : NaN),
  max: (xs) => (xs.length ? Math.max(...xs) : NaN),
  total: sum,
  count: (xs) => xs.length,
  length: (xs) => xs.length,
  gcd: (xs) => xs.reduce(gcd2),
  lcm: (xs) => xs.reduce((a, b) => (a && b ? Math.abs(a * b) / gcd2(a, b) : 0)),
};

function trig(name: string, deg: boolean): ((x: number) => number) | null {
  const k = deg ? Math.PI / 180 : 1;
  const inv = deg ? 180 / Math.PI : 1;
  switch (name) {
    case "sin": return (x) => Math.sin(x * k);
    case "cos": return (x) => Math.cos(x * k);
    case "tan": return (x) => Math.tan(x * k);
    case "csc": return (x) => 1 / Math.sin(x * k);
    case "sec": return (x) => 1 / Math.cos(x * k);
    case "cot": return (x) => 1 / Math.tan(x * k);
    case "arcsin": return (x) => Math.asin(x) * inv;
    case "arccos": return (x) => Math.acos(x) * inv;
    case "arctan": return (x) => Math.atan(x) * inv;
    case "arccsc": return (x) => Math.asin(1 / x) * inv;
    case "arcsec": return (x) => Math.acos(1 / x) * inv;
    case "arccot": return (x) => (Math.atan(1 / x) + (x < 0 ? Math.PI : 0)) * inv;
  }
  return null;
}
const ONE_ARG: Record<string, (x: number) => number> = {
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, ln: Math.log, log: Math.log10, exp: Math.exp,
  sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, sign: Math.sign,
};

// ---------------------------------------------------------------- compile

export function compile(node: Node, look: (name: string) => Lookup | null, angle: AngleMode): Fn {
  const c = (n: Node): Fn => compile(n, look, angle);
  switch (node.t) {
    case "num": {
      const v = node.v;
      return () => v;
    }
    case "var": {
      const l = look(node.name);
      if (l?.kind === "param") {
        const i = l.index;
        return (p) => p[i];
      }
      if (l?.kind === "value") {
        const v = l.value;
        return () => v;
      }
      if (node.name in CONSTANTS) {
        const v = CONSTANTS[node.name];
        return () => v;
      }
      throw new EvalError(`${node.name} isn’t defined`, node.name);
    }
    case "neg": {
      const a = c(node.a);
      return (p) => map1(a(p), (x) => -x);
    }
    case "deg": {
      const a = c(node.a);
      // in degree mode the trig functions already read degrees
      return angle === "deg" ? a : (p) => map1(a(p), (x) => (x * Math.PI) / 180);
    }
    case "pct": {
      const a = c(node.a);
      return (p) => map1(a(p), (x) => x / 100);
    }
    case "fact": {
      const a = c(node.a);
      return (p) => map1(a(p), factorial);
    }
    case "bin": {
      const a = c(node.a);
      const b = c(node.b);
      switch (node.op) {
        case "+":
          return (p) => {
            const x = a(p), y = b(p);
            return typeof x === "number" && typeof y === "number" ? x + y : map2(x, y, (u, v) => u + v);
          };
        case "-":
          return (p) => {
            const x = a(p), y = b(p);
            return typeof x === "number" && typeof y === "number" ? x - y : map2(x, y, (u, v) => u - v);
          };
        case "*":
          return (p) => {
            const x = a(p), y = b(p);
            return typeof x === "number" && typeof y === "number" ? x * y : map2(x, y, (u, v) => u * v);
          };
        case "/":
          return (p) => {
            const x = a(p), y = b(p);
            return typeof x === "number" && typeof y === "number" ? x / y : map2(x, y, (u, v) => u / v);
          };
        case "^":
          return (p) => map2(a(p), b(p), pow);
      }
      break;
    }
    case "list": {
      const items = node.items.map(c);
      return (p) => flat(items.map((f) => f(p)));
    }
    case "point":
      throw new EvalError("A point can’t be used here");
    case "call": {
      const name = node.name;
      const args = node.args.map(c);
      const t = trig(name, angle === "deg");
      if (t) {
        const a = one(args, name);
        return (p) => map1(a(p), t);
      }
      if (ONE_ARG[name]) {
        const f = ONE_ARG[name];
        const a = one(args, name);
        return (p) => map1(a(p), f);
      }
      if (LIST_FNS[name]) {
        const f = LIST_FNS[name];
        return (p) => f(flat(args.map((g) => g(p))));
      }
      if (name === "round") {
        if (args.length === 1) return (p) => map1(args[0](p), Math.round);
        return (p) => map2(args[0](p), args[1](p), (x, d) => Math.round(x * 10 ** d) / 10 ** d);
      }
      if (name === "nroot") return (p) => map2(args[0](p), args[1](p), nthRoot);
      if (name === "logb") return (p) => map2(args[0](p), args[1](p), (x, b) => Math.log(x) / Math.log(b));
      if (name === "nCr" || name === "nPr" || name === "mod") {
        if (args.length !== 2) throw new EvalError(`${name} needs two numbers`);
        const f = name === "nCr" ? nCr : name === "nPr" ? nPr : (a: number, b: number) => ((a % b) + b) % b;
        return (p) => map2(args[0](p), args[1](p), f);
      }
      const l = look(name);
      if (l?.kind === "fn") {
        if (args.length !== l.params) throw new EvalError(`${name} takes ${l.params} input${l.params === 1 ? "" : "s"}`);
        const call = l.call;
        if (args.length === 1) {
          const a = args[0];
          return (p) => {
            const v = a(p);
            return isList(v) ? v.map((x) => call([x]) as number) : call([v]);
          };
        }
        return (p) => call(args.map((g) => g(p) as number));
      }
      // f(x) where f is a constant: multiplication, like Desmos (a(x+1) = a·(x+1))
      if (l?.kind === "value" && args.length === 1) {
        const v = l.value;
        const a = args[0];
        return (p) => map2(v, a(p), (u, w) => u * w);
      }
      throw new EvalError(`${name} isn’t defined`, name);
    }
  }
  throw new EvalError("Can’t read that");
}

function one(args: Fn[], name: string): Fn {
  if (args.length !== 1) throw new EvalError(`${name} takes one input`);
  return args[0];
}

// ---------------------------------------------------------------- showing numbers

/** A number the way a calculator shows it: up to 10 significant digits, no trailing zeros. */
export function formatNumber(v: number): string {
  if (Number.isNaN(v)) return "undefined";
  if (!Number.isFinite(v)) return v > 0 ? "∞" : "−∞";
  if (Math.abs(v) < 1e-12) return "0";
  const a = Math.abs(v);
  let s: string;
  if (a >= 1e12 || a < 1e-6) {
    const [m, e] = v.toExponential(9).split("e");
    s = `${trimZeros(m)}×10^${Number(e)}`;
  } else {
    s = trimZeros(v.toPrecision(10));
    if (s.includes("e")) s = trimZeros(Number(s).toFixed(10));
  }
  return s.replace(/^-/, "−");
}
function trimZeros(s: string) {
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

/** The same number as a simple fraction, when it really is one (like 0.375 → 3/8). */
export function toFraction(v: number, maxDen = 10000): { n: number; d: number } | null {
  if (!Number.isFinite(v) || Number.isInteger(v)) return null;
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, x = v;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(x);
    [h1, h0] = [a * h1 + h0, h1];
    [k1, k0] = [a * k1 + k0, k1];
    if (k1 > maxDen) return null;
    if (Math.abs(v - h1 / k1) < 1e-12 * Math.max(1, Math.abs(v))) return { n: h1, d: k1 };
    const frac = x - a;
    if (frac < 1e-15) break;
    x = 1 / frac;
  }
  return null;
}

/** Regression results: 6 significant digits, like a calculator's fit panel. */
export function formatStat(v: number): string {
  if (!Number.isFinite(v)) return formatNumber(v);
  return formatNumber(Number(v.toPrecision(6)));
}

export function formatValue(v: Val): string {
  if (isList(v)) return `[${v.map(formatNumber).join(", ")}]`;
  return formatNumber(v);
}
