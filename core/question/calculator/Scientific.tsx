"use client";

import { useEffect, useRef, useState } from "react";
import katex from "katex";
import type { MathfieldElement } from "mathlive";
import { cn } from "@/core/design/ui";
import { formatNumber, type AngleMode } from "./evaluate";
import { Keypad, type Page } from "./Keypad";
import { focusField, giveCursor, MathInput } from "./MathInput";
import { analyze, type Row } from "./model";

/**
 * QuantumTest's scientific calculator: type a calculation, press Enter, and it joins the list above
 * with its answer. "ans" is the last answer; a tap on an answer switches between decimal and fraction
 * (handy for typed-answer questions).
 */

type Entry = {
  id: number;
  latex: string;
  value?: number;
  text?: string;
  fraction?: string;
  error?: string;
};

function tex(latex: string) {
  try {
    // MathLive may write 2^10 without braces; KaTeX would read that as 2¹0
    const braced = latex.replace(/([\^_])(\d{2,})/g, "$1{$2}");
    return katex.renderToString(braced, {
      throwOnError: false,
      output: "html",
    });
  } catch {
    return latex;
  }
}

export default function Scientific({ visible }: { visible: boolean }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [latex, setLatex] = useState("");
  const [angle, setAngle] = useState<AngleMode>("rad");
  const [asFraction, setAsFraction] = useState<Record<number, boolean>>({});
  const [page, setPage] = useState<Page>("main");
  const field = useRef<MathfieldElement | null>(null);
  const history = useRef<HTMLDivElement>(null);
  const inputBox = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  // live answer while typing
  const ans = [...entries].reverse().find((e) => e.value !== undefined)?.value;
  const rows: Row[] = [
    ...(ans !== undefined
      ? [
          {
            id: "ans",
            kind: "expr" as const,
            latex: `\\operatorname{ans}=${numLatex(ans)}`,
            color: "0",
          },
        ]
      : []),
    { id: "now", kind: "expr", latex, color: "0" },
  ];
  const live = latex.trim() ? analyze(rows, angle)[rows.length - 1] : null;

  useEffect(() => {
    history.current?.scrollTo({ top: history.current.scrollHeight });
  }, [entries.length]);
  // Opening this tab puts the cursor in the box, ready to type.
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => focusField(inputBox.current), 50);
    return () => clearTimeout(t);
  }, [visible]);

  const enter = () => {
    if (!latex.trim()) return;
    const r = analyze(rows, angle)[rows.length - 1];
    setEntries((es) => [
      ...es,
      {
        id: nextId.current++,
        latex,
        value: r.number,
        text: r.value,
        fraction: r.fraction,
        error: r.value === undefined ? r.error || (r.missing?.length ? `${r.missing[0]} isn’t defined` : "Can’t work this out") : undefined,
      },
    ]);
    setLatex("");
    if (field.current) giveCursor(field.current);
  };

  return (
    <div className="qt-calc absolute inset-0 flex flex-col bg-paper text-ink" aria-hidden={!visible}>
      <div ref={history} className="min-h-0 flex-1 overflow-y-auto">
        {entries.map((e) => (
          <div key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-[color:var(--calc-line)] px-4 py-3">
            <div className="min-w-0 overflow-x-auto text-[18px]" dangerouslySetInnerHTML={{ __html: tex(e.latex) }} />
            {e.error ? (
              <p className="ml-auto font-[Arial,Helvetica,sans-serif] text-[13px] text-incorrect">{e.error}</p>
            ) : (
              <button
                type="button"
                onClick={() => e.fraction && setAsFraction((f) => ({ ...f, [e.id]: !f[e.id] }))}
                className={cn("ml-auto font-[Times_New_Roman,Times,serif] text-[19px]", e.fraction && "cursor-pointer hover:text-pine")}
                title={e.fraction ? "Switch fraction / decimal" : undefined}
              >
                <span className="text-[color:var(--calc-row-ink)]">= </span>
                {asFraction[e.id] && e.fraction ? e.fraction.replace("-", "−") : e.text}
              </button>
            )}
          </div>
        ))}
      </div>
      <div ref={inputBox} className="shrink-0 border-t border-[color:var(--calc-line)] px-4 pb-1 pt-3">
        <MathInput value={latex} onChange={setLatex} onEnter={enter} register={(mf) => (field.current = mf)} label="Calculation" className="min-h-[32px]" />
        <p className="h-6 text-right font-[Times_New_Roman,Times,serif] text-[17px] text-[color:var(--calc-row-ink)]">{live?.value !== undefined ? `= ${live.value}` : ""}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1 border-t border-[color:var(--calc-line)] bg-[color:var(--calc-kp)] px-2 pt-1.5 font-[Arial,Helvetica,sans-serif] text-[15px] text-[color:var(--calc-ink)]">
        <div role="tablist" aria-label="Keys" className="flex">
          {(["main", "abc", "func"] as const).map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={page === p}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => setPage(p)}
              className={cn("border-b-[3px] px-2.5 pb-1 pt-1", page === p ? "border-pine" : "border-transparent opacity-60 hover:opacity-100")}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="ml-2 flex overflow-hidden rounded-[3px] border border-[color:var(--calc-key2-bd)] text-[13px]">
          {(["rad", "deg"] as const).map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={angle === a}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => setAngle(a)}
              className={cn("px-2 py-1", angle === a ? "bg-pine text-pine-ink" : "bg-[image:var(--calc-key)]")}
            >
              {a.toUpperCase()}
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <button
          type="button"
          disabled={!entries.length && !latex}
          onClick={() => {
            setEntries([]);
            setLatex("");
          }}
          className="px-2 py-1 text-[14px] opacity-70 hover:opacity-100 disabled:opacity-30"
        >
          clear all
        </button>
      </div>
      <Keypad layout="scientific" page={page} onPage={setPage} field={() => field.current} onEnter={enter} />
    </div>
  );
}

/** A number written so the calculator reads it back exactly (1e-7 → 1\cdot10^{-7}). */
function numLatex(n: number) {
  const s = String(n);
  if (!s.includes("e")) return s;
  const [m, e] = s.split("e");
  return `${m}\\cdot10^{${Number(e)}}`;
}

export { formatNumber };
