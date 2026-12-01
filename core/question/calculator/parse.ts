/**
 * Reads the LaTeX that the math typing box (MathLive) produces, like `y=\frac{1}{2}x^2-3` or
 * `\sin\left(x\right)`, into a small tree the calculator can evaluate. Only the math SAT questions use:
 * numbers, letters with subscripts, + − × ÷, powers, fractions, roots, |abs|, !, %, functions, lists,
 * points, and one relation (=, <, >, ≤, ≥, or ~ for a regression).
 */

export type Node =
  | { t: "num"; v: number }
  | { t: "var"; name: string }
  | { t: "bin"; op: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node }
  | { t: "neg"; a: Node }
  | { t: "call"; name: string; args: Node[] }
  | { t: "list"; items: Node[] }
  | { t: "point"; x: Node; y: Node }
  | { t: "fact"; a: Node }
  | { t: "pct"; a: Node }
  /** 30° : degrees, whatever the radians/degrees setting (like Desmos). */
  | { t: "deg"; a: Node };

export type Rel = "=" | "<" | ">" | "<=" | ">=" | "~";
export type Statement = { lhs: Node; rel: Rel | null; rhs: Node | null };

export class ParseError extends Error {}

/** Built-in functions (names as the calculator knows them). */
export const BUILTINS = new Set([
  "sin", "cos", "tan", "csc", "sec", "cot", "arcsin", "arccos", "arctan", "arccsc", "arcsec", "arccot",
  "sinh", "cosh", "tanh", "ln", "log", "exp", "sqrt", "nroot", "abs", "floor", "ceil", "round", "sign",
  "mean", "median", "stdev", "stdevp", "var", "varp", "min", "max", "total", "count", "length", "mad",
  "nCr", "nPr", "mod", "gcd", "lcm", "logb",
]);
const ALIASES: Record<string, string> = {
  stddev: "stdev", stdDev: "stdev", stdevs: "stdev", sum: "total", ncr: "nCr", npr: "nPr", lcd: "lcm",
  arcsinh: "arcsinh", sign: "sign", sgn: "sign", ceiling: "ceil",
};
const INVERSE: Record<string, string> = { sin: "arcsin", cos: "arccos", tan: "arctan", csc: "arccsc", sec: "arcsec", cot: "arccot" };
const GREEK: Record<string, string> = { pi: "pi", theta: "theta", alpha: "alpha", beta: "beta", tau: "tau", phi: "phi", lambda: "lambda", mu: "mu", sigma: "sigma" };
const SKIP = new Set(["left", "right", "displaystyle", "textstyle", ",", ";", ":", "!", " ", "quad", "qquad", "mathrm", "mathit", "operatorname", "text", "textrm", "mathbf", "bigl", "bigr", "Bigl", "Bigr", "big", "Big"]);

type Tok =
  | { k: "num"; v: string }
  | { k: "letter"; v: string }
  | { k: "cmd"; v: string }
  | { k: "sym"; v: string }
  | { k: "word"; v: string }; // a multi-letter name from \operatorname{...}

function tokenize(src: string): Tok[] {
  // the degree sign, however MathLive writes it: 30^{\circ}, 30^\circ, 30\degree, 30°
  src = src.replace(/\^\{\s*\\circ\s*\}|\^\\circ\b|\\degree\b/g, "°");
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\n" || c === "\t") {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      const v = src.slice(i, j);
      if ((v.match(/\./g) ?? []).length > 1 || v === ".") throw new ParseError("number");
      out.push({ k: "num", v });
      i = j;
      continue;
    }
    if (c === "\\") {
      let j = i + 1;
      if (j < src.length && /[a-zA-Z]/.test(src[j])) {
        while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
      } else j++;
      const name = src.slice(i + 1, j);
      i = j;
      if (name === "operatorname" || name === "mathrm" || name === "text" || name === "textrm" || name === "mathit") {
        // \operatorname{mean} → one word; \mathrm{e} → the letter e
        while (src[i] === " ") i++;
        if (src[i] === "{") {
          // the matching brace (MathLive may nest: \operatorname{\mathrm{ans}})
          let depth = 0, end = i;
          for (; end < src.length; end++) {
            if (src[end] === "{") depth++;
            else if (src[end] === "}" && --depth === 0) break;
          }
          if (depth !== 0) throw new ParseError("brace");
          const word = src.slice(i + 1, end).replace(/\\[a-zA-Z]+/g, "").replace(/[{}\\\s]/g, "");
          i = end + 1;
          if (word.length === 1) out.push({ k: "letter", v: word });
          else if (word) out.push({ k: "word", v: word });
          continue;
        }
        continue;
      }
      if (SKIP.has(name)) continue;
      if (name === "placeholder") throw new ParseError("incomplete");
      out.push({ k: "cmd", v: name });
      continue;
    }
    if (/[a-zA-Z]/.test(c)) {
      out.push({ k: "letter", v: c });
      i++;
      continue;
    }
    out.push({ k: "sym", v: c });
    i++;
  }
  return joinSpelledNames(out);
}

/**
 * Names typed as plain letters. MathLive normally turns "pi", "sqrt", "mean" into symbols as they are
 * typed, but a fast typist can beat it (right after Enter), leaving p·i. Desmos always reads these as the
 * names, so we do too: "pi" and "theta" anywhere in a run of letters, a function name at the end of a run
 * when "(" follows ("mean(1,2,3)", "sqrt(9)").
 */
const SPELLED_CONSTANTS = ["theta", "pi"];
const BARE_FNS = new Set(["sqrt", "sin", "cos", "tan", "ln", "log"]);
function joinSpelledNames(toks: Tok[]): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < toks.length) {
    if (toks[i].k !== "letter") {
      out.push(toks[i++]);
      continue;
    }
    let j = i;
    while (j < toks.length && toks[j].k === "letter") j++;
    const run = toks.slice(i, j).map((t) => t.v).join("");
    const next = toks[j];
    // "sqrt9", "ln5": a one-input function can take a number without brackets
    const callFollows = next !== undefined && ((next.k === "sym" && next.v === "(") || (next.k === "num" && BARE_FNS.has(run.slice(-4).replace(/^.*?(sqrt|sin|cos|tan|ln|log)$/, "$1"))));
    // a function name that ends the run, longest first
    let fnStart = run.length;
    if (callFollows) {
      for (let k = 0; k < run.length - 1; k++) {
        const name = run.slice(k);
        if (BUILTINS.has(name) || ALIASES[name]) {
          fnStart = k;
          break;
        }
      }
    }
    const head = run.slice(0, fnStart);
    for (let k = 0; k < head.length; ) {
      const c = SPELLED_CONSTANTS.find((w) => head.startsWith(w, k));
      if (c) {
        out.push({ k: "cmd", v: c });
        k += c.length;
      } else out.push({ k: "letter", v: head[k++] });
    }
    if (fnStart < run.length) out.push({ k: "word", v: run.slice(fnStart) });
    i = j;
  }
  return out;
}

const CMD_SYMBOL: Record<string, string> = {
  cdot: "*", times: "*", div: "/", le: "<=", leq: "<=", ge: ">=", geq: ">=", lt: "<", gt: ">", sim: "~",
  lparen: "(", rparen: ")", lbrack: "[", rbrack: "]", lbrace: "{", rbrace: "}", vert: "|", lvert: "|", rvert: "|",
  mid: "|", "{": "LB", "}": "RB", "%": "%", "_": "_", "&": "&", "#": "#", "$": "$", ast: "*", neq: "!=",
  le_: "<=", leqslant: "<=", geqslant: ">=", approx: "~",
};

class Parser {
  private p = 0;
  constructor(
    private toks: Tok[],
    private fns: Set<string>,
  ) {}

  private peek(o = 0): Tok | undefined {
    return this.toks[this.p + o];
  }
  private sym(t: Tok | undefined): string | null {
    if (!t) return null;
    if (t.k === "sym") return t.v;
    if (t.k === "cmd" && CMD_SYMBOL[t.v]) return CMD_SYMBOL[t.v];
    return null;
  }
  private isSym(v: string, o = 0) {
    return this.sym(this.peek(o)) === v;
  }
  private take(v: string) {
    if (!this.isSym(v)) throw new ParseError(`expected ${v}`);
    this.p++;
  }
  done() {
    return this.p >= this.toks.length;
  }

  statement(): Statement {
    const lhs = this.expr();
    const s = this.sym(this.peek());
    let rel: Rel | null = null;
    if (s === "=" || s === "~") rel = s as Rel;
    else if (s === "<" || s === ">") {
      rel = s;
      if (this.isSym("=", 1)) {
        this.p++;
        rel = s === "<" ? "<=" : ">=";
      }
    } else if (s === "<=" || s === ">=") rel = s;
    if (!rel) {
      if (!this.done()) throw new ParseError("unexpected");
      return { lhs, rel: null, rhs: null };
    }
    this.p++;
    const rhs = this.expr();
    if (!this.done()) throw new ParseError("one relation only");
    return { lhs, rel, rhs };
  }

  expr(): Node {
    let a = this.term();
    for (;;) {
      const s = this.sym(this.peek());
      if (s === "+" || s === "-") {
        this.p++;
        a = { t: "bin", op: s, a, b: this.term() };
      } else return a;
    }
  }

  private startsFactor(): boolean {
    const t = this.peek();
    if (!t) return false;
    if (t.k === "num" || t.k === "letter" || t.k === "word") return true;
    if (t.k === "cmd") {
      if (CMD_SYMBOL[t.v]) return ["(", "[", "|", "LB"].includes(CMD_SYMBOL[t.v]);
      return true; // \frac, \sqrt, \sin, \pi ...
    }
    return t.v === "(" || t.v === "[" || t.v === "{" || t.v === "|";
  }

  term(): Node {
    let a = this.unary();
    for (;;) {
      const s = this.sym(this.peek());
      if (s === "*" || s === "/") {
        this.p++;
        a = { t: "bin", op: s, a, b: this.unary() };
      } else if (s !== "|" && this.startsFactor()) {
        a = { t: "bin", op: "*", a, b: this.power() };
      } else if (s === "|" && this.absCanOpen()) {
        a = { t: "bin", op: "*", a, b: this.power() };
      } else return a;
    }
  }

  /** `|` starts a new |...| only if a matching closing bar follows (so `|x||y|` works). */
  private absCanOpen() {
    let depth = 0;
    for (let k = this.p + 1; k < this.toks.length; k++) {
      const s = this.sym(this.toks[k]);
      if (s === "(" || s === "[" || s === "LB" || (this.toks[k].k === "sym" && this.toks[k].v === "{")) depth++;
      else if (s === ")" || s === "]" || s === "RB" || (this.toks[k].k === "sym" && this.toks[k].v === "}")) depth--;
      if (depth < 0) return false;
      if (depth === 0 && s === "|") return !this.inAbs;
    }
    return false;
  }
  private inAbs = false;

  unary(): Node {
    const s = this.sym(this.peek());
    if (s === "-") {
      this.p++;
      return { t: "neg", a: this.unary() };
    }
    if (s === "+") {
      this.p++;
      return this.unary();
    }
    return this.power();
  }

  /** The exponent after ^: a braced group, or a single token. */
  private exponent(): Node {
    const t = this.peek();
    if (t && t.k === "sym" && t.v === "{") return this.group();
    if (this.isSym("-")) {
      this.p++;
      return { t: "neg", a: this.exponent() };
    }
    if (t && t.k === "num") {
      // x^23 typed without braces: LaTeX means x^2·3, but MathLive always braces; take the digits.
      this.p++;
      return { t: "num", v: Number(t.v) };
    }
    return this.primary();
  }

  power(): Node {
    let base = this.postfix(this.primary());
    if (this.isSym("^")) {
      this.p++;
      const e = this.exponent();
      base = { t: "bin", op: "^", a: base, b: this.unaryPow(e) };
    }
    return base;
  }
  // a^b^c is right-associative
  private unaryPow(e: Node): Node {
    if (this.isSym("^")) {
      this.p++;
      return { t: "bin", op: "^", a: e, b: this.unaryPow(this.exponent()) };
    }
    return e;
  }

  private postfix(n: Node): Node {
    for (;;) {
      const t = this.peek();
      if (t && t.k === "sym" && t.v === "!") {
        this.p++;
        n = { t: "fact", a: n };
      } else if (this.isSym("%")) {
        this.p++;
        n = { t: "pct", a: n };
        // "20% of 50", like Desmos
        const a = this.peek(), b = this.peek(1);
        const ofWord = a?.k === "word" && a.v === "of";
        const ofLetters = a?.k === "letter" && a.v === "o" && b?.k === "letter" && b.v === "f";
        if (ofWord || ofLetters) {
          this.p += ofWord ? 1 : 2;
          n = { t: "bin", op: "*", a: n, b: this.term() };
        }
      } else if (this.isSym("°")) {
        this.p++;
        n = { t: "deg", a: n };
      } else return n;
    }
  }

  /** `{ ... }` from LaTeX: plain grouping. */
  private group(): Node {
    this.take("{");
    const e = this.expr();
    this.take("}");
    return e;
  }
  private groupOrSym(): Node {
    const t = this.peek();
    if (t && t.k === "sym" && t.v === "{") return this.group();
    // \frac12 style: one token
    const n = this.peek();
    if (!n) throw new ParseError("incomplete");
    if (n.k === "num") {
      // \frac12: one digit each; the rest of the number stays for the next read
      if (n.v.length > 1) this.toks[this.p] = { k: "num", v: n.v.slice(1) };
      else this.p++;
      return { t: "num", v: Number(n.v[0]) };
    }
    return this.primary();
  }

  private subscript(): string {
    if (!this.isSym("_")) return "";
    this.p++;
    const t = this.peek();
    if (t && t.k === "sym" && t.v === "{") {
      this.p++;
      let s = "";
      while (!this.done() && !(this.peek()!.k === "sym" && this.peek()!.v === "}")) {
        const x = this.peek()!;
        s += x.k === "cmd" ? x.v : x.v;
        this.p++;
      }
      this.take("}");
      return s;
    }
    if (t && (t.k === "num" || t.k === "letter")) {
      this.p++;
      return t.k === "num" ? t.v[0] : t.v;
    }
    throw new ParseError("subscript");
  }

  /** Arguments in parentheses: (a, b, ...). */
  private parenArgs(): Node[] {
    this.take("(");
    const args = [this.expr()];
    while (this.isSym(",")) {
      this.p++;
      args.push(this.expr());
    }
    this.take(")");
    return args;
  }

  /** A function applied without parentheses: `\sin 2x` = sin(2x) (the following product, like Desmos). */
  private bareArg(): Node {
    let a = this.power();
    while (!this.isSym("|") && this.startsFactor() && !this.isFnStart()) {
      a = { t: "bin", op: "*", a, b: this.power() };
    }
    return a;
  }
  private isFnStart() {
    const t = this.peek();
    if (!t) return false;
    if (t.k === "cmd") return BUILTINS.has(t.v) || t.v === "arcsin" || t.v === "log" || t.v === "ln";
    return t.k === "word";
  }

  private applyFn(name: string): Node {
    // \sin^{-1} = arcsin, \sin^2 x = (sin x)^2
    let powAfter: Node | null = null;
    if (this.isSym("^")) {
      this.p++;
      const e = this.exponent();
      if (e.t === "neg" && e.a.t === "num" && e.a.v === 1 && INVERSE[name]) name = INVERSE[name];
      else powAfter = e;
    }
    let base: Node | null = null;
    if (name === "log" && this.isSym("_")) {
      this.p++;
      const t = this.peek();
      base = t && t.k === "sym" && t.v === "{" ? this.group() : this.primary();
      name = "logb";
    }
    const args = this.isSym("(") ? this.parenArgs() : [this.bareArg()];
    if (base) args.push(base);
    let n: Node = { t: "call", name, args };
    if (powAfter) n = { t: "bin", op: "^", a: n, b: powAfter };
    return n;
  }

  primary(): Node {
    const t = this.peek();
    if (!t) throw new ParseError("incomplete");
    const s = this.sym(t);

    if (t.k === "num") {
      this.p++;
      return { t: "num", v: Number(t.v) };
    }
    if (s === "(") {
      this.p++;
      const a = this.expr();
      if (this.isSym(",")) {
        this.p++;
        const b = this.expr();
        this.take(")");
        return { t: "point", x: a, y: b };
      }
      this.take(")");
      return a;
    }
    if (s === "[") {
      this.p++;
      const items: Node[] = [];
      if (!this.isSym("]")) {
        items.push(this.expr());
        while (this.isSym(",")) {
          this.p++;
          items.push(this.expr());
        }
      }
      this.take("]");
      return { t: "list", items };
    }
    if (t.k === "sym" && t.v === "{") return this.group();
    if (s === "|") {
      this.p++;
      const was = this.inAbs;
      this.inAbs = true;
      const a = this.expr();
      this.inAbs = was;
      this.take("|");
      return { t: "call", name: "abs", args: [a] };
    }
    if (t.k === "word") {
      this.p++;
      const name = ALIASES[t.v] ?? t.v;
      if (BUILTINS.has(name) || this.fns.has(name)) return this.applyFn(name);
      // a named value, like ans on the scientific calculator
      return { t: "var", name: t.v };
    }
    if (t.k === "cmd") {
      this.p++;
      const v = t.v;
      if (v === "frac" || v === "dfrac" || v === "tfrac") {
        const a = this.groupOrSym();
        const b = this.groupOrSym();
        return { t: "bin", op: "/", a, b };
      }
      if (v === "sqrt") {
        let index: Node | null = null;
        if (this.isSym("[")) {
          this.p++;
          index = this.expr();
          this.take("]");
        }
        const a = this.groupOrSym();
        return index ? { t: "call", name: "nroot", args: [a, index] } : { t: "call", name: "sqrt", args: [a] };
      }
      if (v === "exponentialE") return { t: "var", name: "e" };
      if (v === "infty") return { t: "num", v: Infinity };
      if (GREEK[v]) return { t: "var", name: GREEK[v] + this.subscriptSuffix() };
      const name = ALIASES[v] ?? v;
      if (BUILTINS.has(name)) return this.applyFn(name);
      throw new ParseError(`unknown \\${v}`);
    }
    if (t.k === "letter") {
      this.p++;
      const name = t.v + this.subscriptSuffix();
      // f(x) with a user function f
      if (this.fns.has(name) && this.isSym("(")) return { t: "call", name, args: this.parenArgs() };
      return { t: "var", name };
    }
    throw new ParseError(`unexpected ${t.v}`);
  }

  private subscriptSuffix() {
    const s = this.subscript();
    return s ? `_${s}` : "";
  }
}

/**
 * Reads one row. `fns` lists the user's own function names (like f, g) so `f(x)` is a call and not
 * f times x. Throws ParseError for anything incomplete or unknown.
 */
export function parseRow(latex: string, fns: Set<string> = new Set()): Statement {
  const toks = tokenize(latex);
  if (!toks.length) throw new ParseError("empty");
  return new Parser(toks, fns).statement();
}

/** Function names a row defines, like `f(x)=...` → f; read loosely before the full parse. */
export function definedFunctionName(latex: string): { name: string; params: string[] } | null {
  const m = latex.replace(/\\left|\\right/g, "").match(/^\s*([a-zA-Z](?:_\{?[a-zA-Z0-9]+\}?)?)\s*\(\s*([a-zA-Z](?:\s*,\s*[a-zA-Z])*)\s*\)\s*=/);
  if (!m) return null;
  const name = m[1].replace(/[{}]/g, "");
  if (name === "x" || name === "y") return null;
  return { name, params: m[2].split(",").map((s) => s.trim()) };
}

/** Every variable name used in a tree. */
export function variablesOf(n: Node, out = new Set<string>()): Set<string> {
  switch (n.t) {
    case "var":
      out.add(n.name);
      break;
    case "bin":
      variablesOf(n.a, out);
      variablesOf(n.b, out);
      break;
    case "neg":
    case "fact":
    case "pct":
    case "deg":
      variablesOf(n.a, out);
      break;
    case "call":
      n.args.forEach((a) => variablesOf(a, out));
      break;
    case "list":
      n.items.forEach((a) => variablesOf(a, out));
      break;
    case "point":
      variablesOf(n.x, out);
      variablesOf(n.y, out);
      break;
  }
  return out;
}

/** Every user function called in a tree. */
export function callsOf(n: Node, out = new Set<string>()): Set<string> {
  if (n.t === "call") {
    if (!BUILTINS.has(n.name)) out.add(n.name);
    n.args.forEach((a) => callsOf(a, out));
  } else if (n.t === "bin") {
    callsOf(n.a, out);
    callsOf(n.b, out);
  } else if (n.t === "neg" || n.t === "fact" || n.t === "pct" || n.t === "deg") callsOf(n.a, out);
  else if (n.t === "list") n.items.forEach((a) => callsOf(a, out));
  else if (n.t === "point") {
    callsOf(n.x, out);
    callsOf(n.y, out);
  }
  return out;
}
