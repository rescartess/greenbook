"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MathfieldElement } from "mathlive";
import { cn } from "@/core/design/ui";

/**
 * The on-screen keypad, laid out like the testing calculator's (owner request 29 Nov 2026: same sizes,
 * same key groups, same pages): letters and symbols on the left, numbers in the middle, functions,
 * arrows, delete and Enter on the right. Letters are alphabetical, as on test day. Keys type into the
 * last math box the student used; pressing a key never takes the cursor away from it.
 * Measured on the real one: keys 46 × 36 px with 4 px gaps, groups of 4 | 4 | 2 columns.
 */

export type Page = "main" | "abc" | "func";
type Tone = "light" | "dark" | "blue";
type Key = {
  label: ReactNode;
  aria: string;
  latex?: string;
  cmd?: string;
  tone?: Tone;
  /** width in key columns (1.5 for delete and shift) */
  span?: number;
  page?: Page;
  enter?: boolean;
  functions?: boolean;
  shift?: boolean;
  /** math glyphs use the serif math face */
  math?: boolean;
  /** a letter key: shows a capital while shift is on */
  letter?: string;
};
/** A number is an empty gap of that many columns. */
type Group = (Key | number)[];
type Layout = { cols: number[]; rows: Group[][] };

const k = (latex: string, label: ReactNode, aria: string, tone: Tone = "light", math = true): Key => ({ latex, label, aria, tone, math });
const sup = (a: string, b: string) => (
  <span>
    <i>{a}</i>
    <sup className="text-[0.7em]">{b}</sup>
  </span>
);
const DIGIT = (d: string) => k(d, d, d, "dark");
const LEFT: Key = {
  label: "←",
  aria: "Left",
  cmd: "moveToPreviousChar",
  tone: "dark",
};
const RIGHT: Key = {
  label: "→",
  aria: "Right",
  cmd: "moveToNextChar",
  tone: "dark",
};
const BACK = (span = 1.5): Key => ({
  label: <BackIcon />,
  aria: "Delete",
  cmd: "deleteBackward",
  tone: "dark",
  span,
});
const ENTER = (span = 2): Key => ({
  label: <EnterIcon />,
  aria: "Enter",
  enter: true,
  tone: "blue",
  span,
});
const fn = (name: string, label?: ReactNode) => k(`\\${name}\\left(#0\\right)`, label ?? name, name);
const op = (name: string, label?: ReactNode) => k(`\\operatorname{${name}}\\left(#0\\right)`, label ?? name, name);
const inv = (name: string) =>
  k(
    `\\${name}^{-1}\\left(#0\\right)`,
    <span>
      {name}
      <sup className="text-[0.7em]">−1</sup>
    </span>,
    `inverse ${name}`,
  );

const GRAPH_MAIN: Layout = {
  cols: [4, 4, 2],
  rows: [
    [
      [k("x", <i>x</i>, "x"), k("y", <i>y</i>, "y"), k("^{2}", sup("a", "2"), "squared"), k("^{#?}", sup("a", "b"), "to the power")],
      [DIGIT("7"), DIGIT("8"), DIGIT("9"), k("\\frac{#@}{#?}", "÷", "divide")],
      [
        {
          label: "functions",
          aria: "Functions",
          functions: true,
          tone: "dark",
          span: 2,
        },
      ],
    ],
    [
      [k("(", "(", "open parenthesis"), k(")", ")", "close parenthesis"), k("<", "<", "less than"), k(">", ">", "greater than")],
      [DIGIT("4"), DIGIT("5"), DIGIT("6"), k("\\cdot", "×", "times")],
      [LEFT, RIGHT],
    ],
    [
      [
        k(
          "\\left|#0\\right|",
          <span>
            |<i>a</i>|
          </span>,
          "absolute value",
        ),
        k(",", ",", "comma"),
        k("\\le", "≤", "less than or equal"),
        k("\\ge", "≥", "greater than or equal"),
      ],
      [DIGIT("1"), DIGIT("2"), DIGIT("3"), k("-", "−", "minus")],
      [0.5, BACK()],
    ],
    [
      [{ label: "ABC", aria: "Letters", page: "abc", tone: "dark" }, k("\\sim", "~", "regression tilde", "dark"), k("\\sqrt{#0}", "√", "square root"), k("\\pi", "π", "pi")],
      [DIGIT("0"), k(".", ".", "point", "dark"), k("=", "=", "equals"), k("+", "+", "plus")],
      [ENTER()],
    ],
  ],
};

const letter = (l: string): Key => ({ ...k(l, <i>{l}</i>, l), letter: l });
const ABC = "abcdefghijklmnopqrstuvwxyz".split("");
const SHIFT: Key = {
  label: <ShiftIcon />,
  aria: "Capital letter",
  shift: true,
  tone: "dark",
  span: 1.5,
};

const GRAPH_ABC: Layout = {
  cols: [10],
  rows: [
    [ABC.slice(0, 10).map(letter)],
    [ABC.slice(10, 20).map(letter)],
    [[SHIFT, ...ABC.slice(20).map(letter), k("\\theta", <i>θ</i>, "theta"), BACK()]],
    [
      [
        { label: "123", aria: "Numbers", page: "main", tone: "dark", span: 2 },
        k(
          "_{#?}",
          <span>
            <i>a</i>
            <sub className="text-[0.7em]">b</sub>
          </span>,
          "subscript",
        ),
        k("!", "!", "factorial"),
        k("[#0]", "[ ]", "list"),
        k("\\%", "%", "percent"),
        k("\\sim", "~", "regression tilde"),
        k(",", ",", "comma"),
        ENTER(),
      ],
    ],
  ],
};

const SCI_MAIN: Layout = {
  cols: [3, 4, 2],
  rows: [
    [
      [
        k("^{2}", sup("a", "2"), "squared"),
        k("^{#?}", sup("a", "b"), "to the power"),
        k(
          "\\left|#0\\right|",
          <span>
            |<i>a</i>|
          </span>,
          "absolute value",
        ),
      ],
      [DIGIT("7"), DIGIT("8"), DIGIT("9"), k("\\div", "÷", "divide")],
      [k("\\%", "%", "percent"), k("\\frac{#@}{#?}", <Frac />, "fraction")],
    ],
    [
      [
        k("\\sqrt{#0}", "√", "square root"),
        k(
          "\\sqrt[#?]{#0}",
          <span>
            <sup className="text-[0.65em]">n</sup>√
          </span>,
          "nth root",
        ),
        k("\\pi", "π", "pi"),
      ],
      [DIGIT("4"), DIGIT("5"), DIGIT("6"), k("\\cdot", "×", "times")],
      [LEFT, RIGHT],
    ],
    [
      [fn("sin"), fn("cos"), fn("tan")],
      [DIGIT("1"), DIGIT("2"), DIGIT("3"), k("-", "−", "minus")],
      [0.5, BACK()],
    ],
    [
      [k("(", "(", "open parenthesis"), k(")", ")", "close parenthesis"), k(",", ",", "comma")],
      [DIGIT("0"), k(".", ".", "point", "dark"), k("\\operatorname{ans}", "ans", "last answer"), k("+", "+", "plus")],
      [ENTER()],
    ],
  ],
};

const SCI_FUNC: Layout = {
  cols: [3, 3],
  rows: [
    [
      [fn("sin"), fn("cos"), fn("tan")],
      [
        k("^{#?}", sup("a", "b"), "to the power"),
        k("\\sqrt{#0}", "√", "square root"),
        k(
          "\\sqrt[#?]{#0}",
          <span>
            <sup className="text-[0.65em]">n</sup>√
          </span>,
          "nth root",
        ),
      ],
    ],
    [
      [inv("sin"), inv("cos"), inv("tan")],
      [k("e^{#?}", sup("e", "x"), "e to the power"), op("abs"), op("round")],
    ],
    [
      [op("mean"), op("stdev"), op("stdevp")],
      [fn("ln"), fn("log"), BACK(1)],
    ],
    [
      [op("nPr"), op("nCr"), k("!", "!", "factorial")],
      [k("e", <i>e</i>, "e"), k("\\pi", "π", "pi"), ENTER(1)],
    ],
  ],
};

const SCI_ABC: Layout = {
  cols: [10],
  rows: [
    [ABC.slice(0, 10).map(letter)],
    [[0.5, ...ABC.slice(10, 19).map(letter), 0.5]],
    [[k("=", "=", "equals", "dark"), ...ABC.slice(19).map(letter), k(",", ",", "comma"), BACK(1)]],
    [
      [
        SHIFT,
        k("(", "(", "open parenthesis"),
        k(")", ")", "close parenthesis"),
        k("[#0]", "[ ]", "list"),
        k("!", "!", "factorial"),
        k("'", "′", "prime"),
        k("\\theta", <i>θ</i>, "theta"),
        k("\\pi", "π", "pi"),
        ENTER(1.5),
      ],
    ],
  ],
};

/** The functions panel of the graphing keypad (only what our calculator can work out). */
const FUNCTIONS: [string, Key[]][] = [
  ["Trig functions", [fn("sin"), fn("cos"), fn("tan"), fn("csc"), fn("sec"), fn("cot")]],
  ["Inverse trig functions", [inv("sin"), inv("cos"), inv("tan"), inv("csc"), inv("sec"), inv("cot")]],
  ["Statistics", [op("mean"), op("median"), op("min"), op("max"), op("stdev"), op("stdevp"), op("var"), op("varp"), op("mad"), op("count"), op("total")]],
  [
    "Logs and powers",
    [
      op("exp"),
      fn("ln"),
      fn("log"),
      k(
        "\\log_{#?}\\left(#0\\right)",
        <span>
          log<sub className="text-[0.7em]">a</sub>
        </span>,
        "log base",
      ),
      k("e^{#?}", sup("e", "x"), "e to the power"),
      k(
        "10^{#?}",
        <span>
          10<sup className="text-[0.7em]">x</sup>
        </span>,
        "ten to the power",
      ),
    ],
  ],
  [
    "Number theory",
    [
      op("lcm"),
      op("gcd"),
      op("mod"),
      op("ceil"),
      op("floor"),
      op("round"),
      op("sign"),
      k(
        "\\sqrt[#?]{#0}",
        <span>
          <sup className="text-[0.65em]">n</sup>√
        </span>,
        "nth root",
      ),
      op("nPr"),
      op("nCr"),
      k("!", "!", "factorial"),
    ],
  ],
  ["Hyperbolic trig functions", [fn("sinh"), fn("cosh"), fn("tanh")]],
];

const TONE: Record<Tone, string> = {
  light: "bg-[image:var(--calc-key)] border-[color:var(--calc-key-bd)] text-[color:var(--calc-ink)]",
  dark: "bg-[image:var(--calc-key2)] border-[color:var(--calc-key2-bd)] text-[color:var(--calc-ink)]",
  blue: "border-transparent bg-pine text-pine-ink",
};

export function Keypad({
  field,
  onEnter,
  compact,
  layout = "graphing",
  page: pageProp,
  onPage,
  onClose,
}: {
  field: () => MathfieldElement | null;
  onEnter: () => void;
  compact?: boolean;
  layout?: "graphing" | "scientific";
  /** The scientific calculator shows its page tabs above the keys and controls the page itself. */
  page?: Page;
  onPage?: (p: Page) => void;
  /** Graphing: the tab on top of the keypad that hides it. */
  onClose?: () => void;
}) {
  const [own, setOwn] = useState<Page>("main");
  const page = pageProp ?? own;
  const setPage = onPage ?? setOwn;
  const [shift, setShift] = useState(false);
  const [fnOpen, setFnOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fnOpen) return;
    const close = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setFnOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setFnOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [fnOpen]);

  const lay = layout === "scientific" ? (page === "abc" ? SCI_ABC : page === "func" ? SCI_FUNC : SCI_MAIN) : page === "abc" ? GRAPH_ABC : GRAPH_MAIN;

  const press = (key: Key) => {
    if (key.functions) return setFnOpen((o) => !o);
    if (key.page) return setPage(key.page);
    if (key.shift) return setShift((s) => !s);
    if (key.enter) return onEnter();
    const mf = field();
    if (!mf) return;
    mf.focus();
    let latex = key.latex;
    if (key.letter && shift) {
      latex = key.letter.toUpperCase();
      setShift(false);
    }
    if (latex) mf.executeCommand(["insert", latex, { selectionMode: "placeholder", focus: true }]);
    else if (key.cmd) mf.executeCommand(key.cmd as unknown as Parameters<MathfieldElement["executeCommand"]>[0]);
    setFnOpen(false);
  };

  const h = compact ? "h-8" : "h-9";
  const button = (key: Key, i: number) => (
    <button
      key={i}
      type="button"
      aria-label={key.shift ? (shift ? "Capital letter (on)" : "Capital letter") : key.aria}
      aria-pressed={key.shift ? shift : key.functions ? fnOpen : undefined}
      aria-expanded={key.functions ? fnOpen : undefined}
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => press(key)}
      style={{ flex: `${key.span ?? 1} 1 0` }}
      className={cn(
        "flex min-w-0 select-none items-center justify-center rounded-[3px] border px-0.5 leading-none shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_1px_0_rgb(0_0_0/0.05)] active:brightness-90",
        h,
        key.math ? "font-[Times_New_Roman,Times,serif] text-[18px]" : "font-[Arial,Helvetica,sans-serif] text-[16px]",
        TONE[key.tone ?? "light"],
        (key.shift && shift) || (key.functions && fnOpen) ? "ring-2 ring-pine ring-inset" : "",
      )}
    >
      {key.letter ? <i>{shift ? key.letter.toUpperCase() : key.letter}</i> : key.label}
    </button>
  );

  return (
    <div ref={box} className="qt-calc relative shrink-0 border-t border-[color:var(--calc-line)] bg-[color:var(--calc-kp)] px-1.5 pb-1.5 pt-1.5" role="group" aria-label="Keypad">
      {onClose ? (
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={onClose}
          aria-label="Hide keypad"
          className="absolute -top-[38px] left-0 flex h-[38px] w-[76px] items-center justify-center gap-1.5 rounded-tr-[6px] border border-b-0 border-l-0 border-[color:var(--calc-line)] bg-[color:var(--calc-kp)] text-[color:var(--calc-ink)]"
        >
          <KeyboardIcon />
          <svg width="10" height="7" viewBox="0 0 10 7" aria-hidden="true">
            <path d="M0 0h10L5 7z" fill="currentColor" />
          </svg>
        </button>
      ) : null}
      {fnOpen ? (
        <div
          className="absolute bottom-[calc(100%+6px)] right-1.5 z-30 w-[min(330px,calc(100%-12px))] rounded-[6px] border border-[color:var(--calc-line)] bg-paper shadow-[0_6px_24px_rgb(0_0_0/0.22)]"
          role="dialog"
          aria-label="Functions"
        >
          <div className="max-h-[min(300px,50vh)] overflow-y-auto px-3 pb-3 pt-1">
            {FUNCTIONS.map(([title, keys]) => (
              <section key={title} className="pt-3">
                <h3 className="pb-1.5 font-[Arial,Helvetica,sans-serif] text-[12px] font-semibold tracking-[0.04em] text-graphite">{title}</h3>
                <div className="grid grid-cols-3 gap-1.5">
                  {keys.map((key, i) => (
                    <div key={i} className="flex">
                      {button({ ...key, tone: "light" }, i)}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : null}
      <div className="mx-auto flex max-w-[720px] flex-col gap-1">
        {lay.rows.map((row, r) => (
          <div
            key={r}
            className="grid gap-x-[clamp(8px,4.5%,30px)]"
            style={{
              gridTemplateColumns: lay.cols.map((c) => `${c}fr`).join(" "),
            }}
          >
            {row.map((group, g) => (
              <div key={g} className="flex min-w-0 gap-1">
                {group.map((key, i) => (typeof key === "number" ? <span key={i} style={{ flex: `${key} 1 0` }} /> : button(key, i)))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function BackIcon() {
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true">
      <path d="M6 0h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6L0 7z" fill="currentColor" />
      <path d="M9.5 4l5 6M14.5 4l-5 6" stroke="var(--calc-key2-solid, #d0d0d0)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function EnterIcon() {
  return (
    <svg width="26" height="14" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M23 1v6H3M7 3L3 7l4 4" />
    </svg>
  );
}

function ShiftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1L1 8.5h4V15h6V8.5h4z" fill="currentColor" />
    </svg>
  );
}

function Frac() {
  return (
    <span className="inline-flex flex-col items-center text-[13px] leading-[1.05]">
      <i>a</i>
      <span className="h-px w-3 bg-current" />
      <i>b</i>
    </span>
  );
}

export function KeyboardIcon() {
  return (
    <svg width="26" height="18" viewBox="0 0 26 18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <rect x="1" y="1" width="24" height="16" rx="2" />
      <path d="M5 5.5h1.5M9 5.5h1.5M13 5.5h1.5M17 5.5h1.5M21 5.5h0M5 9h1.5M9 9h1.5M13 9h1.5M17 9h1.5M7.5 13h11" strokeLinecap="round" />
    </svg>
  );
}
