"use client";

import { useEffect, useRef, useState } from "react";
import katex from "katex";
import type { MathfieldElement } from "mathlive";
import { cn } from "@/core/design/ui";
import { formatNumber, type AngleMode } from "./evaluate";
import { Keypad } from "./Keypad";
import { MathInput } from "./MathInput";
import { analyze, type Row } from "./model";

/**
 * QuantumTest's scientific calculator: type a calculation, press Enter, and it joins the list above
 * with its answer. "ans" is the last answer; a tap on an answer switches between decimal and fraction
 * (handy for typed-answer questions).
 */

type Entry = { id: number; latex: string; value?: number; text?: string; fraction?: string; error?: string };

function tex(latex: string) {
  try {
    return katex.renderToString(latex, { throwOnError: false, output: "html" });
  } catch {
    return latex;
  }
}

export default function Scientific({ visible }: { visible: boolean }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [latex, setLatex] = useState("");
  const [angle, setAngle] = useState<AngleMode>("rad");
  const [asFraction, setAsFraction] = useState<Record<number, boolean>>({});
  const field = useRef<MathfieldElement | null>(null);
  const history = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  // live answer while typing
  const ans = [...entries].reverse().find((e) => e.value !== undefined)?.value;
  const rows: Row[] = [
    ...(ans !== undefined ? [{ id: "ans", kind: "expr" as const, latex: `\\operatorname{ans}=${numLatex(ans)}`, color: "0" }] : []),
    { id: "now", kind: "expr", latex, color: "0" },
  ];
  const live = latex.trim() ? analyze(rows, angle)[rows.length - 1] : null;

  useEffect(() => {
    history.current?.scrollTo({ top: history.current.scrollHeight });
  }, [entries.length]);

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
    field.current?.focus();
  };

  return (
    <div className="absolute inset-0 flex flex-col bg-paper text-ink" aria-hidden={!visible}>
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-hairline bg-mist px-3 text-[13px]">
        <span className="text-graphite">Angles</span>
        {(["rad", "deg"] as const).map((a) => (
          <button key={a} type="button" aria-pressed={angle === a} onClick={() => setAngle(a)} className={cn("rounded-[6px] border px-2.5 py-0.5", angle === a ? "border-pine bg-pine text-pine-ink" : "border-hairline bg-paper")}>
            {a === "rad" ? "Radians" : "Degrees"}
          </button>
        ))}
        <span className="flex-1" />
        {entries.length ? (
          <button type="button" onClick={() => setEntries([])} className="rounded px-2 py-0.5 text-graphite hover:bg-canvas hover:text-ink">
            Clear
          </button>
        ) : null}
      </div>
      <div ref={history} className="min-h-0 flex-1 overflow-y-auto">
        {entries.map((e) => (
          <div key={e.id} className="border-b border-hairline px-4 py-2.5">
            <div className="overflow-x-auto text-[17px]" dangerouslySetInnerHTML={{ __html: tex(e.latex) }} />
            {e.error ? (
              <p className="mt-1 text-right text-[13px] text-incorrect">{e.error}</p>
            ) : (
              <button
                type="button"
                onClick={() => e.fraction && setAsFraction((f) => ({ ...f, [e.id]: !f[e.id] }))}
                className={cn("mt-0.5 block w-full text-right font-[Roboto,system-ui,sans-serif] text-[18px] font-semibold", e.fraction && "hover:text-pine")}
                title={e.fraction ? "Switch fraction / decimal" : undefined}
              >
                = {asFraction[e.id] && e.fraction ? e.fraction.replace("-", "−") : e.text}
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="shrink-0 border-t-2 border-ink/80 px-3 py-2">
        <MathInput value={latex} onChange={setLatex} onEnter={enter} register={(mf) => (field.current = mf)} label="Calculation" className="min-h-[34px] text-[20px]" />
        <p className="h-5 text-right font-[Roboto,system-ui,sans-serif] text-[14px] text-graphite">{live?.value !== undefined ? `= ${live.value}` : ""}</p>
      </div>
      <Keypad layout="scientific" field={() => field.current} onEnter={enter} />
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
