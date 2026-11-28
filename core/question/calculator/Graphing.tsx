"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { flushSync } from "react-dom";
import type { MathfieldElement } from "mathlive";
import { cn } from "@/core/design/ui";
import { useTheme } from "@/core/design/theme";
import { pointsOfInterest, snap, type Poi, type View } from "./curves";
import { formatStat, type AngleMode } from "./evaluate";
import { Keypad } from "./Keypad";
import { focusField, MathInput } from "./MathInput";
import { analyze, type Graphable, type Row, type RowResult } from "./model";
import { distanceTo, render, type Drawn, type Theme } from "./plot";

/**
 * QuantumTest's own graphing calculator (owner request 29 Nov 2026): the parts of a graphing
 * calculator that SAT Math questions use. Rows of math on the left, the graph on the right; click a
 * curve to see where it crosses the axes and other graphs and its highest and lowest points.
 */

const PALETTE = {
  light: ["#c8443e", "#2f6fb0", "#2e8b46", "#6a46b0", "#d97316", "#1f2328"],
  dark: ["#ff7a73", "#6fb1ff", "#5fd07b", "#b394ff", "#ffa95a", "#e8ecef"],
};
const THEMES: Record<"light" | "dark", Omit<Theme, "bg">> = {
  light: { minor: "rgba(0,0,0,0.055)", major: "rgba(0,0,0,0.13)", axis: "#2b2f33", label: "#4f565c", poi: "#7a8288", tag: "#1f2328", tagInk: "#ffffff" },
  dark: { minor: "rgba(255,255,255,0.06)", major: "rgba(255,255,255,0.13)", axis: "#d5dbe0", label: "#aab4bb", poi: "#9aa4ab", tag: "#e7edf2", tagInk: "#111417" },
};

let seq = 0;
const uid = () => `r${++seq}`;

function newExpr(color: number, latex = ""): Row {
  return { id: uid(), kind: "expr", latex, color: String(color) };
}

export default function Graphing({ visible }: { visible: boolean }) {
  const { theme } = useTheme();
  const [rows, setRows] = useState<Row[]>(() => [newExpr(0)]);
  const [selected, setSelected] = useState<string | null>(null);
  const [angle, setAngle] = useState<AngleMode>("rad");
  const [keypad, setKeypad] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [settings, setSettings] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const nextColor = useRef(1);
  /** The row just added: its box takes the cursor as soon as it exists. */
  const [fresh, setFresh] = useState<string | null>(null);
  const field = useRef<MathfieldElement | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const results = useMemo(() => analyze(rows, angle), [rows, angle]);
  const palette = PALETTE[theme];

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setNarrow(el.clientWidth < 440));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const update = (id: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? ({ ...r, ...patch } as Row) : r)));
  const focusRow = (id: string) => requestAnimationFrame(() => focusField(list.current?.querySelector(`[data-row="${id}"]`) as HTMLElement | null));
  const addAfter = (id: string | null, row?: Row) => {
    const r = row ?? newExpr(nextColor.current++ % 6);
    // At once, so keys typed right after Enter land in the new row.
    flushSync(() => {
      setRows((rs) => {
        const i = id ? rs.findIndex((x) => x.id === id) : rs.length - 1;
        const out = [...rs];
        out.splice(i + 1, 0, r);
        return out;
      });
      if (r.kind === "expr") setFresh(r.id);
    });
    return r;
  };
  const remove = (id: string) => {
    setRows((rs) => {
      const i = rs.findIndex((x) => x.id === id);
      const out = rs.filter((x) => x.id !== id);
      if (!out.length) out.push(newExpr(nextColor.current++ % 6));
      const prev = out[Math.max(0, i - 1)];
      if (prev) focusRow(prev.id);
      return out;
    });
    if (selected === id) setSelected(null);
  };
  const addTable = () => {
    const used = new Set(rows.filter((r) => r.kind === "table").map((r) => (r.kind === "table" ? r.headers[0] : "")));
    let k = 1;
    while (used.has(`x_{${k}}`)) k++;
    addAfter(null, { id: uid(), kind: "table", headers: [`x_{${k}}`, `y_{${k}}`], cells: [["", ""]], color: String(nextColor.current++ % 6) });
  };
  const addSlider = (name: string) => addAfter(rows[rows.length - 1]?.id ?? null, newExpr(nextColor.current++ % 6, `${name}=1`));

  const items = useMemo(
    () =>
      rows.map((r, i) => ({
        color: palette[Number(r.color) % palette.length],
        graphs: r.hidden ? [] : results[i]?.graphs ?? [],
        selected: r.id === selected,
      })),
    [rows, results, palette, selected],
  );

  return (
    <div ref={root} className="absolute inset-0 flex flex-col bg-paper text-ink" aria-hidden={!visible}>
      <div className={cn("flex min-h-0 flex-1", narrow ? "flex-col" : "flex-row")}>
        {listOpen ? (
          <div className={cn("flex min-h-0 flex-col border-hairline", narrow ? "max-h-[45%] border-b" : "w-[clamp(200px,42%,340px)] border-r")}>
            <div className="flex h-10 shrink-0 items-center gap-1 border-b border-hairline bg-mist px-1.5">
              <AddMenu onExpr={() => addAfter(null)} onTable={addTable} />
              <span className="flex-1" />
              <button type="button" aria-label="Settings" aria-expanded={settings} onClick={() => setSettings((s) => !s)} className="rounded p-1.5 text-ink-soft hover:bg-canvas">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.1-.4-.4-2.1z" /></svg>
              </button>
              <button type="button" aria-label="Hide the list" onClick={() => setListOpen(false)} className="rounded p-1.5 text-ink-soft hover:bg-canvas">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={narrow ? "M6 15l6-6 6 6" : "M15 6l-6 6 6 6M20 6l-6 6 6 6"} /></svg>
              </button>
            </div>
            {settings ? (
              <div className="flex shrink-0 items-center gap-2 border-b border-hairline px-3 py-2 text-[13px]">
                <span className="text-graphite">Angles</span>
                {(["rad", "deg"] as const).map((a) => (
                  <button key={a} type="button" aria-pressed={angle === a} onClick={() => setAngle(a)} className={cn("rounded-[6px] border px-2.5 py-1", angle === a ? "border-pine bg-pine text-pine-ink" : "border-hairline")}>
                    {a === "rad" ? "Radians" : "Degrees"}
                  </button>
                ))}
              </div>
            ) : null}
            <div ref={list} className="min-h-0 flex-1 overflow-y-auto">
              {rows.map((r, i) =>
                r.kind === "expr" ? (
                  <ExprRowView
                    key={r.id}
                    row={r}
                    n={i + 1}
                    color={palette[Number(r.color) % palette.length]}
                    result={results[i]}
                    selected={selected === r.id}
                    onChange={(latex) => update(r.id, { latex })}
                    onFocus={() => setSelected(r.id)}
                    onEnter={() => addAfter(r.id)}
                    onDelete={() => remove(r.id)}
                    onToggle={() => update(r.id, { hidden: !r.hidden })}
                    onMove={(d) => {
                      const j = i + (d === "up" ? -1 : 1);
                      if (rows[j]) focusRow(rows[j].id);
                    }}
                    onSlider={(name, v) => update(r.id, { latex: `${name}=${v}` })}
                    onAddSlider={addSlider}
                    register={(mf) => (field.current = mf)}
                    autoFocus={fresh === r.id}
                  />
                ) : (
                  <TableView
                    key={r.id}
                    row={r}
                    n={i + 1}
                    color={palette[Number(r.color) % palette.length]}
                    onCells={(cells) => update(r.id, { cells })}
                    onDelete={() => remove(r.id)}
                    onToggle={() => update(r.id, { hidden: !r.hidden })}
                  />
                ),
              )}
              <button type="button" onClick={() => addAfter(null)} className="block h-12 w-full text-left text-[13px] text-graphite hover:bg-mist">
                <span className="pl-12">Add a row</span>
              </button>
            </div>
            <div className="flex h-10 shrink-0 items-center border-t border-hairline bg-mist px-1.5">
              <button type="button" aria-pressed={keypad} onClick={() => setKeypad((k) => !k)} aria-label={keypad ? "Hide keypad" : "Show keypad"} className={cn("flex items-center gap-1.5 rounded px-2 py-1 text-[13px]", keypad ? "bg-ink text-paper" : "text-ink-soft hover:bg-canvas")}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></svg>
                Keypad
              </button>
            </div>
          </div>
        ) : null}
        <div className="relative min-h-0 min-w-0 flex-1">
          {!listOpen ? (
            <button type="button" aria-label="Show the list" onClick={() => setListOpen(true)} className="absolute left-2 top-2 z-10 rounded-[6px] border border-hairline bg-paper p-1.5 text-ink-soft shadow-sm hover:bg-mist">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6M4 6l6 6-6 6" /></svg>
            </button>
          ) : null}
          <GraphView items={items} rows={rows} selected={selected} onSelect={setSelected} theme={theme} visible={visible} />
        </div>
      </div>
      {keypad ? <Keypad field={() => field.current} onEnter={() => addAfter(selected)} compact={narrow} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- rows

function AddMenu({ onExpr, onTable }: { onExpr: () => void; onTable: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" aria-label="Add" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="rounded p-1.5 text-ink-soft hover:bg-canvas">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
      </button>
      {open ? (
        <div className="absolute left-0 top-9 z-20 w-36 overflow-hidden rounded-[8px] border border-hairline bg-paper py-1 text-[14px] shadow-lg" onMouseLeave={() => setOpen(false)}>
          {[
            ["Expression", onExpr],
            ["Table", onTable],
          ].map(([label, f]) => (
            <button
              key={label as string}
              type="button"
              className="block w-full px-3 py-2 text-left hover:bg-mist"
              onClick={() => {
                setOpen(false);
                (f as () => void)();
              }}
            >
              {label as string}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Gutter({ n, color, hidden, onToggle, graphs }: { n: number; color: string; hidden?: boolean; onToggle: () => void; graphs: boolean }) {
  return (
    <div className="flex w-10 shrink-0 flex-col items-center gap-1.5 bg-mist pt-1.5 text-[11px] text-graphite">
      <span>{n}</span>
      {graphs ? (
        <button
          type="button"
          aria-label={hidden ? "Show on graph" : "Hide on graph"}
          aria-pressed={!hidden}
          onClick={onToggle}
          className="h-5 w-5 rounded-full border-2"
          style={{ borderColor: color, background: hidden ? "transparent" : color }}
        />
      ) : null}
    </div>
  );
}

function ExprRowView({
  row,
  n,
  color,
  result,
  selected,
  onChange,
  onFocus,
  onEnter,
  onDelete,
  onToggle,
  onMove,
  onSlider,
  onAddSlider,
  register,
  autoFocus,
}: {
  row: Extract<Row, { kind: "expr" }>;
  n: number;
  color: string;
  result: RowResult | undefined;
  selected: boolean;
  onChange: (latex: string) => void;
  onFocus: () => void;
  onEnter: () => void;
  onDelete: () => void;
  onToggle: () => void;
  onMove: (d: "up" | "down") => void;
  onSlider: (name: string, v: number) => void;
  onAddSlider: (name: string) => void;
  register: (mf: MathfieldElement | null) => void;
  autoFocus?: boolean;
}) {
  const [asFraction, setAsFraction] = useState(false);
  const graphs = !!result && (result.graphs.length > 0 || (row.hidden === true && !result.value && !result.slider));
  return (
    <div data-row={row.id} className={cn("group relative flex border-b border-hairline", selected && "bg-pine-tint/40")}>
      {selected ? <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: color }} /> : null}
      <Gutter n={n} color={color} hidden={row.hidden} onToggle={onToggle} graphs={graphs || !!row.hidden} />
      <div className="min-w-0 flex-1 py-1.5 pl-2 pr-7">
        <MathInput
          value={row.latex}
          onChange={onChange}
          onFocus={onFocus}
          onEnter={onEnter}
          onDeleteEmpty={onDelete}
          onMoveOut={onMove}
          register={register}
          autoFocus={autoFocus}
          label={`Expression ${n}`}
          className="min-h-[30px]"
        />
        {result?.value !== undefined ? (
          <button type="button" onClick={() => result.fraction && setAsFraction((f) => !f)} className={cn("mt-0.5 block w-full text-right font-[Roboto,system-ui,sans-serif] text-[15px] text-ink-soft", result.fraction && "cursor-pointer hover:text-ink")} title={result.fraction ? "Switch fraction / decimal" : undefined}>
            = {asFraction && result.fraction ? result.fraction.replace("-", "−") : result.value}
          </button>
        ) : null}
        {result?.slider ? <Slider name={result.slider.name} value={result.slider.value} color={color} onChange={(v) => onSlider(result.slider!.name, v)} /> : null}
        {result?.stats ? (
          <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 font-[Roboto,system-ui,sans-serif] text-[13px]">
            {result.stats.map((s) => (
              <div key={s.label} className="contents">
                <dt className="italic text-graphite">{s.label}</dt>
                <dd>= {formatStat(s.value)}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {result?.missing?.length ? (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-graphite">
            add slider:
            {result.missing.map((m) => (
              <button key={m} type="button" onClick={() => onAddSlider(m)} className="rounded-[5px] border border-hairline bg-paper px-2 py-0.5 italic text-ink hover:bg-mist">
                {m.replace(/_\{?(\w+)\}?/, "₍$1₎")}
              </button>
            ))}
          </div>
        ) : null}
        {result?.error ? <p className="mt-0.5 text-[12px] text-incorrect">{result.error}</p> : null}
      </div>
      <button type="button" aria-label={`Delete expression ${n}`} onClick={onDelete} className="absolute right-1 top-1.5 rounded p-1 text-graphite opacity-0 hover:bg-canvas hover:text-ink focus:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  );
}

function Slider({ name, value, color, onChange }: { name: string; value: number; color: string; onChange: (v: number) => void }) {
  const lo = Math.min(-10, Math.floor(value));
  const hi = Math.max(10, Math.ceil(value));
  return (
    <div className="mt-1 flex items-center gap-2 text-[12px] text-graphite">
      <span>{lo}</span>
      <input
        type="range"
        min={lo}
        max={hi}
        step={0.1}
        value={value}
        aria-label={`Slider for ${name}`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 min-w-0 flex-1"
        style={{ accentColor: color }}
      />
      <span>{hi}</span>
    </div>
  );
}

function TableView({
  row,
  n,
  color,
  onCells,
  onDelete,
  onToggle,
}: {
  row: Extract<Row, { kind: "table" }>;
  n: number;
  color: string;
  onCells: (cells: string[][]) => void;
  onDelete: () => void;
  onToggle: () => void;
}) {
  const sub = (h: string) => h.replace(/_\{?(\w+)\}?/, (_, d: string) => d.replace(/\d/g, (c) => "₀₁₂₃₄₅₆₇₈₉"[Number(c)]));
  const cells = row.cells;
  const set = (r: number, c: number, v: string) => {
    const next = cells.map((x) => [...x]);
    next[r][c] = v;
    // always one empty row at the bottom
    if (next[next.length - 1].some((x) => x.trim())) next.push(["", ""]);
    while (next.length > 1 && next[next.length - 1].every((x) => !x.trim()) && next[next.length - 2].every((x) => !x.trim())) next.pop();
    onCells(next);
  };
  return (
    <div data-row={row.id} className="group relative flex border-b border-hairline">
      <Gutter n={n} color={color} hidden={row.hidden} onToggle={onToggle} graphs />
      <div className="min-w-0 flex-1 py-2 pl-2 pr-7">
        <table className="w-full border-collapse font-[Roboto,system-ui,sans-serif] text-[14px]">
          <thead>
            <tr>
              {row.headers.map((h) => (
                <th key={h} className="border border-hairline bg-mist px-2 py-1 text-left font-normal italic">
                  {sub(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells.map((cr, r) => (
              <tr key={r}>
                {cr.map((v, c) => (
                  <td key={c} className="border border-hairline p-0">
                    <input
                      value={v}
                      inputMode="decimal"
                      aria-label={`${sub(row.headers[c])} row ${r + 1}`}
                      onChange={(e) => set(r, c, e.target.value)}
                      className="w-full min-w-0 bg-transparent px-2 py-1 outline-none focus:bg-pine-tint"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" aria-label={`Delete table ${n}`} onClick={onDelete} className="absolute right-1 top-1.5 rounded p-1 text-graphite opacity-0 hover:bg-canvas hover:text-ink focus:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- graph

function GraphView({
  items,
  rows,
  selected,
  onSelect,
  theme,
  visible,
}: {
  items: { color: string; graphs: Graphable[]; selected: boolean }[];
  rows: Row[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  theme: "light" | "dark";
  visible: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  /** units per pixel and the centre: the view follows the box's size */
  const [cam, setCam] = useState({ cx: 0, cy: 0, upp: 0 });
  const [pois, setPois] = useState<Poi[]>([]);
  const [tag, setTag] = useState<{ x: number; y: number } | null>(null);
  const drawn = useRef<Drawn[]>([]);
  const gesture = useRef<{ pointers: Map<number, { x: number; y: number }>; start: { x: number; y: number }; moved: boolean; trace: Graphable | null; pinch: number | null }>({ pointers: new Map(), start: { x: 0, y: 0 }, moved: false, trace: null, pinch: null });
  const [settling, setSettling] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth, h = el.clientHeight;
      setSize({ w, h });
      setCam((c) => (c.upp || !w ? c : { cx: 0, cy: 0, upp: 20 / w }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view: View = useMemo(() => {
    const { w, h } = size;
    return { xmin: cam.cx - (cam.upp * w) / 2, xmax: cam.cx + (cam.upp * w) / 2, ymin: cam.cy - (cam.upp * h) / 2, ymax: cam.cy + (cam.upp * h) / 2 };
  }, [cam, size]);

  // draw
  useEffect(() => {
    const c = canvas.current;
    if (!c || !size.w || !size.h || !cam.upp || !visible) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.round(size.w * dpr) || c.height !== Math.round(size.h * dpr)) {
      c.width = Math.round(size.w * dpr);
      c.height = Math.round(size.h * dpr);
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = getComputedStyle(c).getPropertyValue("--gb-paper").trim() || (theme === "dark" ? "#0f1716" : "#ffffff");
    const raf = requestAnimationFrame(() => {
      drawn.current = render(ctx, view, size.w, size.h, items, pois, tag, { bg, ...THEMES[theme] });
    });
    return () => cancelAnimationFrame(raf);
  }, [items, view, size, pois, tag, theme, visible, cam.upp]);

  // key points of the selected graph, once the view stops moving
  useEffect(() => {
    const idx = rows.findIndex((r) => r.id === selected);
    if (idx < 0 || !items[idx]?.graphs.length || !size.w) {
      const t = setTimeout(() => setPois([]), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      const others = items.flatMap((it, k) => (k === idx ? [] : it.graphs));
      const found: Poi[] = [];
      for (const g of items[idx].graphs) found.push(...pointsOfInterest(g, others, view, size.w, size.h));
      setPois(found);
    }, 120);
    return () => clearTimeout(t);
    // settling re-runs this after a drag ends
  }, [selected, items, rows, view, size, settling]);

  const toPlane = (x: number, y: number) => ({ x: view.xmin + (x / size.w) * (view.xmax - view.xmin), y: view.ymax - (y / size.h) * (view.ymax - view.ymin) });
  const toPx = (x: number, y: number) => ({ x: ((x - view.xmin) / (view.xmax - view.xmin)) * size.w, y: size.h - ((y - view.ymin) / (view.ymax - view.ymin)) * size.h });

  const zoom = useCallback((factor: number, at?: { x: number; y: number }) => {
    setCam((c) => {
      if (!at) return { ...c, upp: Math.min(1e6, Math.max(1e-6, c.upp * factor)) };
      const upp = Math.min(1e6, Math.max(1e-6, c.upp * factor));
      return { cx: at.x + (c.cx - at.x) * (upp / c.upp), cy: at.y + (c.cy - at.y) * (upp / c.upp), upp };
    });
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      setCam((c) => {
        const upp = Math.min(1e6, Math.max(1e-6, c.upp * Math.exp(e.deltaY * 0.0015)));
        const px0 = c.cx + (x - r.width / 2) * c.upp, py0 = c.cy - (y - r.height / 2) * c.upp;
        return { cx: px0 + (c.cx - px0) * (upp / c.upp), cy: py0 + (c.cy - py0) * (upp / c.upp), upp };
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const local = (e: RPointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const traceAt = (g: Graphable, x: number) => {
    if (g.type !== "fx") return;
    const p = toPlane(x, 0);
    const y = g.f(p.x);
    if (Number.isFinite(y)) setTag({ x: snap(p.x), y: snap(y) });
  };

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    const p = local(e);
    box.current!.setPointerCapture(e.pointerId);
    g.pointers.set(e.pointerId, p);
    g.start = p;
    g.moved = false;
    g.trace = null;
    g.pinch = null;
    if (g.pointers.size === 2) {
      const [a, b] = [...g.pointers.values()];
      g.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      return;
    }
    // pressing on the selected curve traces along it
    const idx = rows.findIndex((r) => r.id === selected);
    const near = drawn.current.find((d) => d.item === idx && d.graph.type === "fx" && distanceTo(d, p.x, p.y, view, size.w, size.h) < 10);
    if (near) {
      g.trace = near.graph;
      traceAt(near.graph, p.x);
    }
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g.pointers.has(e.pointerId)) return;
    const p = local(e);
    const prev = g.pointers.get(e.pointerId)!;
    g.pointers.set(e.pointerId, p);
    if (Math.hypot(p.x - g.start.x, p.y - g.start.y) > 3) g.moved = true;
    if (g.pinch !== null && g.pointers.size === 2) {
      const [a, b] = [...g.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = toPlane((a.x + b.x) / 2, (a.y + b.y) / 2);
      zoom(g.pinch / Math.max(d, 1), mid);
      g.pinch = d;
      return;
    }
    if (g.trace) {
      traceAt(g.trace, p.x);
      return;
    }
    setCam((c) => ({ ...c, cx: c.cx - (p.x - prev.x) * c.upp, cy: c.cy + (p.y - prev.y) * c.upp }));
  };
  const up = (e: RPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    g.pointers.delete(e.pointerId);
    if (g.pointers.size) return;
    if (g.moved || g.trace) {
      setSettling((s) => s + 1);
      return;
    }
    // a click: a key point, a plotted point, a curve, or empty space
    const p = local(e);
    const hit = pois.find((q) => {
      const s = toPx(q.x, q.y);
      return Math.hypot(s.x - p.x, s.y - p.y) < 12;
    });
    if (hit) return setTag({ x: hit.x, y: hit.y });
    for (let k = items.length - 1; k >= 0; k--) {
      for (const gr of items[k].graphs) {
        if (gr.type !== "points") continue;
        const pt = gr.pts.find(([x, y]) => {
          const s = toPx(x, y);
          return Math.hypot(s.x - p.x, s.y - p.y) < 10;
        });
        if (pt) {
          onSelect(rows[k].id);
          return setTag({ x: pt[0], y: pt[1] });
        }
      }
    }
    const curve = drawn.current
      .map((d) => ({ d, dist: distanceTo(d, p.x, p.y, view, size.w, size.h) }))
      .filter((x) => x.dist < 10)
      .sort((a, b) => a.dist - b.dist)[0];
    if (curve) {
      onSelect(rows[curve.d.item].id);
      if (curve.d.graph.type === "fx") traceAt(curve.d.graph, p.x);
      else setTag(null);
      return;
    }
    setTag(null);
    onSelect(null);
  };

  return (
    <div className="absolute inset-0">
      <div
        ref={box}
        className="absolute inset-0 touch-none select-none"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        role="img"
        aria-label="Graph"
      >
        <canvas ref={canvas} className="block h-full w-full" />
      </div>
      <div className="absolute right-2 top-2 flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-paper shadow-sm">
        {[
          ["Zoom in", "M12 6v12M6 12h12", () => zoom(1 / 1.6)],
          ["Zoom out", "M6 12h12", () => zoom(1.6)],
          ["Default view", "M4 11l8-7 8 7M6 10v10h12V10", () => setCam({ cx: 0, cy: 0, upp: 20 / Math.max(size.w, 1) })],
        ].map(([label, d, f]) => (
          <button key={label as string} type="button" aria-label={label as string} onClick={f as () => void} className="border-b border-hairline p-1.5 text-ink-soft last:border-0 hover:bg-mist">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d={d as string} />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}
