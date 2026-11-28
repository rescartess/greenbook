"use client";

import { useState, type ReactNode } from "react";
import type { MathfieldElement } from "mathlive";
import { cn } from "@/core/design/ui";

/**
 * The on-screen keypad (like the testing calculator's, with an alphabetical letter page). Keys type into
 * the last math box the student used; pressing a key never takes the cursor away from it.
 */

type Key = { label: ReactNode; aria: string; latex?: string; cmd?: string | [string, ...unknown[]]; wide?: boolean; tone?: "num" | "op" | "act"; page?: Page; enter?: boolean };
type Page = "main" | "abc" | "func";

const ins = (latex: string, label: ReactNode, aria: string, tone?: Key["tone"]): Key => ({ latex, label, aria, tone });

const MAIN: Key[][] = [
  [ins("x", <i>x</i>, "x"), ins("y", <i>y</i>, "y"), ins("^{2}", <span><i>a</i><sup>2</sup></span>, "squared"), ins("^{#?}", <span><i>a</i><sup>b</sup></span>, "to the power"), ins("7", "7", "7", "num"), ins("8", "8", "8", "num"), ins("9", "9", "9", "num"), ins("\\frac{#@}{#?}", "÷", "divide", "op"), { label: "func", aria: "Functions", page: "func", tone: "act" }],
  [ins("(", "(", "open parenthesis"), ins(")", ")", "close parenthesis"), ins("<", "<", "less than"), ins(">", ">", "greater than"), ins("4", "4", "4", "num"), ins("5", "5", "5", "num"), ins("6", "6", "6", "num"), ins("\\cdot", "×", "times", "op"), { label: "←", aria: "Left", cmd: "moveToPreviousChar", tone: "act" }],
  [ins("\\left|#0\\right|", <span>|<i>a</i>|</span>, "absolute value"), ins(",", ",", "comma"), ins("\\le", "≤", "less than or equal"), ins("\\ge", "≥", "greater than or equal"), ins("1", "1", "1", "num"), ins("2", "2", "2", "num"), ins("3", "3", "3", "num"), ins("-", "−", "minus", "op"), { label: "→", aria: "Right", cmd: "moveToNextChar", tone: "act" }],
  [{ label: "A B C", aria: "Letters", page: "abc", tone: "act" }, ins("\\sqrt{#0}", "√", "square root"), ins("\\pi", "π", "pi"), ins("\\sim", "~", "regression tilde"), ins("0", "0", "0", "num"), ins(".", ".", "point", "num"), ins("=", "=", "equals", "op"), ins("+", "+", "plus", "op"), { label: "⌫", aria: "Delete", cmd: "deleteBackward", tone: "act" }],
];

const letters = "abcdefghijklmnopqrstuvwxyz".split("");
const ABC: Key[][] = [
  letters.slice(0, 9).map((l) => ins(l, <i>{l}</i>, l)),
  letters.slice(9, 18).map((l) => ins(l, <i>{l}</i>, l)),
  [...letters.slice(18).map((l) => ins(l, <i>{l}</i>, l)), { label: "⌫", aria: "Delete", cmd: "deleteBackward", tone: "act" }],
  [{ label: "1 2 3", aria: "Numbers", page: "main", tone: "act" }, ins("_{#?}", <span><i>a</i><sub>b</sub></span>, "subscript"), ins("!", "!", "factorial"), ins("\\%", "%", "percent"), ins("\\theta", "θ", "theta"), ins("[#0]", "[ ]", "list"), ins(":", ":", "colon"), ins("'", "′", "prime"), { label: "↵", aria: "Enter", enter: true, tone: "act" }],
];

const fn = (name: string, label?: string) => ins(`\\${name}\\left(#0\\right)`, label ?? name, name);
const op = (name: string) => ins(`\\operatorname{${name}}\\left(#0\\right)`, name, name);
const FUNC: Key[][] = [
  [fn("sin"), fn("cos"), fn("tan"), ins("\\sin^{-1}\\left(#0\\right)", "sin⁻¹", "inverse sine"), ins("\\cos^{-1}\\left(#0\\right)", "cos⁻¹", "inverse cosine"), ins("\\tan^{-1}\\left(#0\\right)", "tan⁻¹", "inverse tangent")],
  [fn("ln"), fn("log"), ins("\\log_{#?}\\left(#0\\right)", "logₐ", "log base"), ins("e^{#?}", "eˣ", "e to the power"), ins("\\sqrt[#?]{#0}", "ⁿ√", "nth root"), ins("10^{#?}", "10ˣ", "ten to the power")],
  [op("mean"), op("median"), op("stdev"), op("stdevp"), op("min"), op("max")],
  [{ label: "1 2 3", aria: "Numbers", page: "main", tone: "act" }, op("nCr"), op("nPr"), op("round"), op("total"), { label: "⌫", aria: "Delete", cmd: "deleteBackward", tone: "act" }],
];

const SCI: Key[][] = [
  [ins("(", "(", "open parenthesis"), ins(")", ")", "close parenthesis"), ins("^{2}", <span><i>a</i><sup>2</sup></span>, "squared"), ins("^{#?}", <span><i>a</i><sup>b</sup></span>, "to the power"), ins("7", "7", "7", "num"), ins("8", "8", "8", "num"), ins("9", "9", "9", "num"), ins("\\frac{#@}{#?}", "÷", "divide", "op"), { label: "⌫", aria: "Delete", cmd: "deleteBackward", tone: "act" }],
  [ins("\\sqrt{#0}", "√", "square root"), ins("\\sqrt[#?]{#0}", "ⁿ√", "nth root"), ins("\\left|#0\\right|", <span>|<i>a</i>|</span>, "absolute value"), ins("\\pi", "π", "pi"), ins("4", "4", "4", "num"), ins("5", "5", "5", "num"), ins("6", "6", "6", "num"), ins("\\cdot", "×", "times", "op"), { label: "←", aria: "Left", cmd: "moveToPreviousChar", tone: "act" }],
  [fn("sin"), fn("cos"), fn("tan"), ins("e", <i>e</i>, "e"), ins("1", "1", "1", "num"), ins("2", "2", "2", "num"), ins("3", "3", "3", "num"), ins("-", "−", "minus", "op"), { label: "→", aria: "Right", cmd: "moveToNextChar", tone: "act" }],
  [{ label: "func", aria: "Functions", page: "func", tone: "act" }, fn("ln"), fn("log"), ins("\\operatorname{ans}", "ans", "last answer"), ins("0", "0", "0", "num"), ins(".", ".", "point", "num"), ins("\\%", "%", "percent"), ins("+", "+", "plus", "op"), { label: "↵", aria: "Enter", enter: true, tone: "act" }],
];

export function Keypad({ field, onEnter, compact, layout = "graphing" }: { field: () => MathfieldElement | null; onEnter: () => void; compact?: boolean; layout?: "graphing" | "scientific" }) {
  const [page, setPage] = useState<Page>("main");
  const rows = page === "main" ? (layout === "scientific" ? SCI : MAIN) : page === "abc" ? ABC : FUNC;
  const press = (k: Key) => {
    if (k.page) return setPage(k.page);
    if (k.enter) return onEnter();
    const mf = field();
    if (!mf) return;
    mf.focus();
    if (k.latex) mf.executeCommand(["insert", k.latex, { selectionMode: "placeholder", focus: true }]);
    else if (k.cmd) mf.executeCommand(k.cmd as Parameters<MathfieldElement["executeCommand"]>[0]);
    if (page === "func") setPage("main");
  };
  return (
    <div className="shrink-0 border-t border-hairline bg-mist p-1.5" role="group" aria-label="Keypad">
      <div className="mx-auto flex max-w-[640px] flex-col gap-1">
        {rows.map((row, r) => (
          <div key={r} className="grid gap-1" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
            {row.map((k, i) => (
              <button
                key={i}
                type="button"
                aria-label={k.aria}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => press(k)}
                className={cn(
                  "flex items-center justify-center rounded-[6px] border border-hairline font-[Roboto,system-ui,sans-serif] shadow-[0_1px_0_rgba(0,0,0,0.08)] active:translate-y-px",
                  compact ? "h-9 text-[14px]" : "h-10 text-[15px]",
                  k.tone === "num" ? "bg-paper font-semibold text-ink" : k.tone === "op" ? "bg-paper text-ink" : k.tone === "act" ? "bg-canvas text-ink-soft" : "bg-paper text-ink",
                  "hover:brightness-95",
                )}
              >
                {k.label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
