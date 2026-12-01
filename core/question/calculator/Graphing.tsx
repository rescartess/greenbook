"use client";

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import type { MathfieldElement } from "mathlive";
import { cn } from "@/core/design/ui";
import { useTheme } from "@/core/design/theme";
import { pointsOfInterest, snap, type Poi, type View } from "./curves";
import { formatStat, type AngleMode } from "./evaluate";
import { Keypad, KeyboardIcon } from "./Keypad";
import { focusField, giveCursor, MathInput } from "./MathInput";
import { analyze, regressionLatex, type Graphable, type RegressionKind, type Row, type RowResult } from "./model";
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
// Shades measured on the testing calculator: minor lines 12% ink, major 40%, axes 90%.
const THEMES: Record<"light" | "dark", Omit<Theme, "bg">> = {
  light: {
    minor: "rgba(0,0,0,0.12)",
    major: "rgba(0,0,0,0.4)",
    axis: "rgba(0,0,0,0.9)",
    label: "#000000",
    poi: "#8f8f8f",
    tag: "#ffffff",
    tagInk: "#000000",
    tagLine: "rgba(0,0,0,0.25)",
  },
  dark: {
    minor: "rgba(255,255,255,0.1)",
    major: "rgba(255,255,255,0.32)",
    axis: "rgba(255,255,255,0.88)",
    label: "#f1f3f5",
    poi: "#a7adb2",
    tag: "#2a2f34",
    tagInk: "#f1f3f5",
    tagLine: "rgba(255,255,255,0.25)",
  },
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
  const [grid, setGrid] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [keypad, setKeypad] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [narrow, setNarrow] = useState(false);
  const nextColor = useRef(1);
  /** The row just added: its box takes the cursor as soon as it exists. */
  const [fresh, setFresh] = useState<string | null>(null);
  const field = useRef<MathfieldElement | null>(null);
  /** What the keypad's Enter does: a new row after an expression, the next cell down in a table. */
  const enterAction = useRef<() => void>(() => {});
  const graph = useRef<GraphControls>(null);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const results = useMemo(() => analyze(rows, angle), [rows, angle]);
  const palette = PALETTE[theme];

  // ---- undo / redo: a checkpoint once typing pauses
  const hist = useRef<{
    past: Row[][];
    future: Row[][];
    saved: Row[];
    restoring: boolean;
    timer: number;
  }>({ past: [], future: [], saved: rows, restoring: false, timer: 0 });
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  useEffect(() => {
    const h = hist.current;
    if (h.restoring) {
      h.restoring = false;
      h.saved = rows;
      return;
    }
    if (rows === h.saved) return;
    setCanUndo(true);
    window.clearTimeout(h.timer);
    h.timer = window.setTimeout(() => {
      h.past.push(h.saved);
      if (h.past.length > 100) h.past.shift();
      h.future = [];
      h.saved = rows;
      setCanRedo(false);
    }, 450);
  }, [rows]);
  const restore = (to: Row[]) => {
    hist.current.restoring = true;
    setRows(to);
    setSelected(null);
  };
  const undo = () => {
    const h = hist.current;
    window.clearTimeout(h.timer);
    // typing not yet saved goes back to the last checkpoint first
    const target = rows !== h.saved ? h.saved : h.past.pop();
    if (!target) return;
    h.future.push(rows);
    restore(target);
    setCanUndo(h.past.length > 0);
    setCanRedo(true);
  };
  const redo = () => {
    const h = hist.current;
    const target = h.future.pop();
    if (!target) return;
    h.past.push(rows);
    restore(target);
    setCanUndo(true);
    setCanRedo(h.future.length > 0);
  };

  // Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Ctrl+Y) undo and redo the whole list, like Desmos, wherever the
  // cursor is inside the calculator (MathLive's own per-box undo is skipped).
  const undoRedo = useRef({ undo: () => {}, redo: () => {} });
  useEffect(() => {
    undoRedo.current = { undo, redo };
  });
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k !== "z" && k !== "y") return;
      e.preventDefault();
      e.stopPropagation();
      if (k === "y" || e.shiftKey) undoRedo.current.redo();
      else undoRedo.current.undo();
    };
    el.addEventListener("keydown", onKey, true);
    return () => el.removeEventListener("keydown", onKey, true);
  }, []);

  // Opening the calculator puts the cursor in the last row, like Desmos, so typing starts there.
  useEffect(() => {
    if (!visible) return;
    let tries = 0;
    const t = window.setInterval(() => {
      const boxes = list.current?.querySelectorAll("[data-row] math-field");
      const last = boxes?.[boxes.length - 1] as MathfieldElement | undefined;
      if (last || ++tries > 30) window.clearInterval(t);
      if (last && !root.current?.contains(document.activeElement)) giveCursor(last);
    }, 50);
    return () => window.clearInterval(t);
  }, [visible]);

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
  const clearAll = () => {
    nextColor.current = 1;
    setRows([newExpr(0)]);
    setSelected(null);
  };
  const addTable = () => {
    const used = new Set(rows.filter((r) => r.kind === "table").map((r) => (r.kind === "table" ? r.headers[0] : "")));
    let k = 1;
    while (used.has(`x_{${k}}`)) k++;
    addAfter(null, {
      id: uid(),
      kind: "table",
      headers: [`x_{${k}}`, `y_{${k}}`],
      cells: [["", ""]],
      color: String(nextColor.current++ % 6),
    });
  };
  const addSlider = (name: string) => addAfter(rows[rows.length - 1]?.id ?? null, newExpr(nextColor.current++ % 6, `${name}=1`));
  /** "Add regression" on a table: a row like y₁ ~ mx₁ + b right under it, drawn in black like the testing calculator. */
  const addRegression = (t: Extract<Row, { kind: "table" }>, kind: RegressionKind) => {
    const latex = regressionLatex(t.headers, kind);
    const existing = rows.find((r) => r.kind === "expr" && r.latex === latex);
    if (existing) return focusRow(existing.id);
    addAfter(t.id, newExpr(5, latex));
  };
  const fitTable = (i: number) => {
    const pts = results[i]?.graphs.flatMap((g) => (g.type === "points" ? g.pts : [])) ?? [];
    graph.current?.fit(pts);
  };

  const items = useMemo(
    () =>
      rows.map((r, i) => ({
        color: palette[Number(r.color) % palette.length],
        graphs: r.hidden ? [] : (results[i]?.graphs ?? []),
        selected: r.id === selected,
      })),
    [rows, results, palette, selected],
  );

  return (
    <div ref={root} className="qt-calc absolute inset-0 flex flex-col bg-paper text-ink" aria-hidden={!visible}>
      <div className={cn("relative flex min-h-0 flex-1", narrow ? "flex-col" : "flex-row")}>
        {listOpen ? (
          <div className={cn("relative flex min-h-0 flex-col border-[color:var(--calc-line)]", narrow ? "max-h-[48%] border-b" : "w-[clamp(220px,46%,340px)] shrink-0 border-r")}>
            <div className="flex h-12 shrink-0 items-center gap-0.5 border-b border-[color:var(--calc-line)] bg-[image:var(--calc-bar)] px-1.5">
              <AddMenu onExpr={() => addAfter(null)} onTable={addTable} />
              <span className="flex-1" />
              <BarButton label="Undo" disabled={!canUndo} onClick={undo}>
                <path d="M9 7H4V2M4.5 7A8 8 0 1 1 6 17" />
              </BarButton>
              <BarButton label="Redo" disabled={!canRedo} onClick={redo}>
                <path d="M15 7h5V2M19.5 7A8 8 0 1 0 18 17" />
              </BarButton>
              <span className="flex-1" />
              <ListMenu onClear={clearAll} />
              <BarButton label={narrow ? "Hide the list" : "Hide the list"} onClick={() => setListOpen(false)}>
                <path d={narrow ? "M6 15l6-6 6 6" : "M12 6l-6 6 6 6M19 6l-6 6 6 6"} />
              </BarButton>
            </div>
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
                    onFocus={() => {
                      setSelected(r.id);
                      enterAction.current = () => addAfter(r.id);
                    }}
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
                    palette={palette}
                    selected={selected === r.id}
                    onCells={(cells) => update(r.id, { cells })}
                    onDelete={() => remove(r.id)}
                    onStyle={(patch) => update(r.id, patch)}
                    onRegression={(kind) => addRegression(r, kind)}
                    onFit={() => fitTable(i)}
                    onCellFocus={(enter) => {
                      setSelected(r.id);
                      enterAction.current = enter;
                    }}
                    register={(mf) => (field.current = mf)}
                  />
                ),
              )}
              {/* The next, empty row: click it to start typing there. */}
              <button type="button" onClick={() => addAfter(null)} aria-label="Add an expression" className="flex h-14 w-full text-left">
                <span className="h-full w-[38px] shrink-0 bg-[linear-gradient(var(--calc-gutter),transparent)] pl-[3px] pt-[2px] font-[Arial,Helvetica,sans-serif] text-[10.5px] text-[color:var(--calc-row-ink)]">
                  {rows.length + 1}
                </span>
              </button>
              <div className="h-14" />
            </div>
            {!keypad ? (
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => setKeypad(true)}
                aria-label="Show keypad"
                className="absolute bottom-2 left-2 z-10 flex h-[38px] w-[76px] items-center justify-center gap-1.5 rounded-[4px] border border-[color:var(--calc-line)] bg-[color:var(--calc-kp)] text-[color:var(--calc-ink)] shadow-[0_1px_2px_rgb(0_0_0/0.12)] hover:brightness-95"
              >
                <KeyboardIcon />
                <svg width="10" height="7" viewBox="0 0 10 7" aria-hidden="true">
                  <path d="M0 7h10L5 0z" fill="currentColor" />
                </svg>
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="relative min-h-0 min-w-0 flex-1">
          {!listOpen ? (
            <button
              type="button"
              aria-label="Show the list"
              onClick={() => setListOpen(true)}
              className="absolute left-2 top-2 z-10 flex h-[35px] w-[35px] items-center justify-center rounded-[4px] border border-[color:var(--calc-line)] bg-[image:var(--calc-btn)] text-[color:var(--calc-ink)] shadow-[0_1px_2px_rgb(0_0_0/0.1)]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 6l6 6-6 6M5 6l6 6-6 6" />
              </svg>
            </button>
          ) : null}
          <GraphView controls={graph} items={items} rows={rows} selected={selected} onSelect={setSelected} theme={theme} visible={visible} settings={{ angle, setAngle, grid, setGrid, numbers, setNumbers }} />
          {!listOpen && !keypad ? (
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => setKeypad(true)}
              aria-label="Show keypad"
              className="absolute bottom-2 left-2 z-10 flex h-[38px] w-[76px] items-center justify-center gap-1.5 rounded-[4px] border border-[color:var(--calc-line)] bg-[color:var(--calc-kp)] text-[color:var(--calc-ink)] shadow-[0_1px_2px_rgb(0_0_0/0.12)]"
            >
              <KeyboardIcon />
            </button>
          ) : null}
        </div>
      </div>
      {keypad ? <Keypad field={() => field.current} onEnter={() => (field.current ? enterAction.current() : addAfter(selected))} compact={narrow} onClose={() => setKeypad(false)} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- rows

function BarButton({ label, onClick, disabled, children, pressed }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode; pressed?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={pressed}
      disabled={disabled}
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-[4px] text-[color:var(--calc-ink)] opacity-75 hover:bg-black/5 hover:opacity-100 disabled:opacity-25 disabled:hover:bg-transparent"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

/** A small menu. `at` places it on the screen itself (for menus inside the scrolling list, which would cut them off). */
function Popup({ open, onClose, className, children, at }: { open: boolean; onClose: () => void; className?: string; children: ReactNode; at?: { left: number; top: number } }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!ref.current?.parentElement?.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      ref={ref}
      style={at}
      className={cn(
        at ? "fixed" : "absolute",
        "z-30 overflow-hidden rounded-[6px] border border-[color:var(--calc-line)] bg-paper py-1 font-[Arial,Helvetica,sans-serif] text-[14px] text-ink shadow-[0_6px_24px_rgb(0_0_0/0.2)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

function AddMenu({ onExpr, onTable }: { onExpr: () => void; onTable: () => void }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className="relative">
      <BarButton label="Add item" pressed={open} onClick={() => setOpen((o) => !o)}>
        <path d="M12 4v16M4 12h16" />
      </BarButton>
      <Popup open={open} onClose={close} className="left-0 top-10 w-40">
        {(
          [
            ["Expression", onExpr, "M4 12h3l3 6 4-12h6"],
            ["Table", onTable, "M3 5h18v14H3zM3 10h18M12 5v14"],
          ] as const
        ).map(([label, f, d]) => (
          <button
            key={label}
            type="button"
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-mist"
            onClick={() => {
              setOpen(false);
              f();
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={d} />
            </svg>
            {label}
          </button>
        ))}
      </Popup>
    </div>
  );
}

function ListMenu({ onClear }: { onClear: () => void }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className="relative">
      <BarButton label="List options" pressed={open} onClick={() => setOpen((o) => !o)}>
        <circle cx="12" cy="12" r="3.2" />
        <path d="M10.3 2.6h3.4l.5 2.6 1.7.9 2.4-1.2 2.4 2.4-1.2 2.4.7 1.7 2.6.5v3.4l-2.6.5-.7 1.7 1.2 2.4-2.4 2.4-2.4-1.2-1.7.7-.5 2.6h-3.4l-.5-2.6-1.7-.7-2.4 1.2-2.4-2.4 1.2-2.4-.7-1.7-2.6-.5v-3.4l2.6-.5.7-1.7-1.2-2.4 2.4-2.4 2.4 1.2 1.7-.9z" />
      </BarButton>
      <Popup open={open} onClose={close} className="right-0 top-10 w-40">
        <button
          type="button"
          className="block w-full px-3 py-2 text-left hover:bg-mist"
          onClick={() => {
            setOpen(false);
            onClear();
          }}
        >
          Delete all
        </button>
      </Popup>
    </div>
  );
}

/** The row's number and its color badge: a wave for a graph, a dot for points; hollow when hidden. */
function Gutter({ n, color, hidden, onToggle, graphs, points, selected }: { n: number; color: string; hidden?: boolean; onToggle: () => void; graphs: boolean; points?: boolean; selected?: boolean }) {
  return (
    <div className={cn("relative flex w-[38px] shrink-0 items-center justify-center", selected ? "bg-pine" : "bg-[color:var(--calc-gutter)]")}>
      <span className={cn("absolute left-[3px] top-[2px] font-[Arial,Helvetica,sans-serif] text-[10.5px] leading-none", selected ? "text-pine-ink" : "text-[color:var(--calc-row-ink)]")}>{n}</span>
      {graphs ? (
        <button
          type="button"
          aria-label={hidden ? "Show on graph" : "Hide on graph"}
          aria-pressed={!hidden}
          onClick={onToggle}
          className="mt-1 flex h-[30px] w-[30px] items-center justify-center rounded-full border-2"
          style={{
            borderColor: color,
            background: hidden ? "var(--gb-paper)" : color,
          }}
        >
          {hidden ? null : points ? (
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
          ) : (
            <svg width="20" height="14" viewBox="0 0 20 14" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M2 10c2.5-9 5.5-9 8-3s5.5 6 8-3" />
            </svg>
          )}
        </button>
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
  const points = !!result && result.graphs.length > 0 && result.graphs.every((g) => g.type === "points");
  return (
    <div data-row={row.id} className={cn("group relative flex min-h-14 border-b border-[color:var(--calc-line)]", selected && "outline outline-1 -outline-offset-1 outline-pine")}>
      <Gutter n={n} color={color} hidden={row.hidden} onToggle={onToggle} graphs={graphs || !!row.hidden} points={points} selected={selected} />
      <div className="min-w-0 flex-1 py-3 pl-3 pr-9">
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
          className="min-h-[28px]"
        />
        {result?.value !== undefined ? (
          <div className="mt-1 flex justify-end">
            <button
              type="button"
              onClick={() => result.fraction && setAsFraction((f) => !f)}
              className={cn("flex items-center gap-2 font-[Times_New_Roman,Times,serif] text-[19px] text-[color:var(--calc-ink)]", result.fraction && "cursor-pointer")}
              title={result.fraction ? "Switch fraction / decimal" : undefined}
            >
              <span className="text-[color:var(--calc-row-ink)]">=</span>
              <span className="rounded-[4px] border border-[color:var(--calc-line)] bg-[image:var(--calc-btn)] px-2 py-0.5">
                {asFraction && result.fraction ? result.fraction.replace("-", "−") : result.value}
              </span>
            </button>
          </div>
        ) : null}
        {result?.slider ? <Slider name={result.slider.name} value={result.slider.value} color={color} onChange={(v) => onSlider(result.slider!.name, v)} /> : null}
        {result?.stats ? (
          <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-2 font-[Times_New_Roman,Times,serif] text-[16px]">
            {result.stats.map((s) => (
              <div key={s.label} className="contents">
                <dt className="italic text-[color:var(--calc-row-ink)]">{s.label.replace(/_\{?(\d+)\}?/, (_, d: string) => d.replace(/\d/g, (c) => "₀₁₂₃₄₅₆₇₈₉"[Number(c)]))}</dt>
                <dd>= {formatStat(s.value)}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {result?.missing?.length ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-[Arial,Helvetica,sans-serif] text-[12px] text-[color:var(--calc-row-ink)]">
            add slider:
            {result.missing.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onAddSlider(m)}
                className="rounded-[3px] border border-[color:var(--calc-line)] bg-[image:var(--calc-btn)] px-2 py-0.5 font-[Times_New_Roman,Times,serif] text-[15px] italic text-[color:var(--calc-ink)]"
              >
                {m.replace(/_\{?(\w+)\}?/, "₍$1₎")}
              </button>
            ))}
            {result.missing.length > 1 ? (
              <button
                type="button"
                onClick={() => [...result.missing!].reverse().forEach((m) => onAddSlider(m))}
                className="rounded-[3px] border border-[color:var(--calc-line)] bg-[image:var(--calc-btn)] px-2 py-0.5 text-[12px] text-[color:var(--calc-ink)]"
              >
                all
              </button>
            ) : null}
          </div>
        ) : null}
        {result?.error ? <p className="mt-1 font-[Arial,Helvetica,sans-serif] text-[12px] text-incorrect">{result.error}</p> : null}
      </div>
      <button
        type="button"
        aria-label={`Delete expression ${n}`}
        onClick={onDelete}
        className={cn(
          "absolute right-1.5 top-2 rounded p-1 text-[color:var(--calc-row-ink)] hover:text-[color:var(--calc-ink)] focus:opacity-100",
          selected ? "opacity-100" : "opacity-0 group-hover:opacity-100",
        )}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <path d="M5 5l14 14M19 5L5 19" />
        </svg>
      </button>
    </div>
  );
}

function Slider({ name, value, color, onChange }: { name: string; value: number; color: string; onChange: (v: number) => void }) {
  const lo = Math.min(-10, Math.floor(value));
  const hi = Math.max(10, Math.ceil(value));
  return (
    <div className="mt-1.5 flex items-center gap-2 font-[Times_New_Roman,Times,serif] text-[14px] text-[color:var(--calc-row-ink)]">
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

/**
 * A table (owner request 29 Nov 2026, like the testing calculator's): cells are math boxes, so the keypad
 * types into them; Enter goes down a row. The dot on the y column opens Points, Lines (joins the points in
 * order), colors and Add regression. The magnifier in the margin zooms the graph to the table's points.
 */
function TableView({
  row,
  n,
  color,
  palette,
  selected,
  onCells,
  onDelete,
  onStyle,
  onRegression,
  onFit,
  onCellFocus,
  register,
}: {
  row: Extract<Row, { kind: "table" }>;
  n: number;
  color: string;
  palette: string[];
  selected: boolean;
  onCells: (cells: string[][]) => void;
  onDelete: () => void;
  onStyle: (patch: Partial<Extract<Row, { kind: "table" }>>) => void;
  onRegression: (kind: RegressionKind) => void;
  onFit: () => void;
  onCellFocus: (enter: () => void) => void;
  register: (mf: MathfieldElement | null) => void;
}) {
  const sub = (h: string) => h.replace(/_\{?(\w+)\}?/, (_, d: string) => d.replace(/\d/g, (c) => "₀₁₂₃₄₅₆₇₈₉"[Number(c)]));
  const box = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ left: number; top: number } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const cells = row.cells;
  const points = row.points !== false;
  const lines = row.lines === true;
  const set = (r: number, c: number, v: string) => {
    const next = cells.map((x) => [...x]);
    next[r][c] = v;
    // always one empty row at the bottom
    if (next[next.length - 1].some((x) => x.trim())) next.push(["", ""]);
    while (next.length > 1 && next[next.length - 1].every((x) => !x.trim()) && next[next.length - 2].every((x) => !x.trim())) next.pop();
    onCells(next);
  };
  const focusCell = (r: number, c: number) => requestAnimationFrame(() => focusField(box.current?.querySelector(`[data-cell="${r}-${c}"]`) as HTMLElement | null));
  // Enter goes down a row (a new row appears once the last one has something in it).
  const down = (r: number, c: number) => focusCell(r + 1, c);
  const colorIndex = Number(row.color) % palette.length;
  return (
    <div data-row={row.id} ref={box} className={cn("group relative flex border-b border-[color:var(--calc-line)]", selected && "outline outline-1 -outline-offset-1 outline-pine")}>
      <div className={cn("relative flex w-[38px] shrink-0 flex-col items-center", selected ? "bg-pine text-pine-ink" : "bg-[color:var(--calc-gutter)] text-[color:var(--calc-row-ink)]")}>
        <span className="absolute left-[3px] top-[2px] font-[Arial,Helvetica,sans-serif] text-[10.5px] leading-none">{n}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="mt-5" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="1.5" />
          <path d="M3 9h18M12 4v16" />
        </svg>
        <span className="flex-1" />
        <button type="button" onClick={onFit} aria-label="Zoom to fit the table" title="Zoom to fit" className="mb-2 rounded p-1 hover:bg-black/10">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6" />
          </svg>
        </button>
      </div>
      <div className="min-w-0 flex-1 py-3 pl-3 pr-9">
        <table className="qt-table w-full border-collapse font-[Times_New_Roman,Times,serif] text-[17px]">
          <thead>
            <tr>
              {row.headers.map((h, c) => (
                <th key={h} className={cn("border-b-2 border-[color:var(--calc-ink)] px-2 py-1 font-normal italic", c === 0 ? "w-1/2 border-r border-r-[color:var(--calc-ink)] text-center" : "text-left")}>
                  {c === 1 ? (
                    <span className="relative inline-flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Points, lines and regression for ${sub(h)}`}
                        aria-expanded={!!menu}
                        title="Points, lines, regression"
                        onClick={(e) => {
                          const r = e.currentTarget.getBoundingClientRect();
                          setMenu((m) => (m ? null : { left: Math.max(8, Math.min(r.left, window.innerWidth - 256)), top: Math.min(r.bottom + 6, window.innerHeight - 260) }));
                        }}
                        className="flex h-[26px] w-[26px] items-center justify-center rounded-full border-2"
                        style={{ borderColor: color, background: points || lines ? color : "var(--gb-paper)" }}
                      >
                        {points ? (
                          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                            <circle cx="4" cy="9.5" r="1.8" fill="#fff" />
                            <circle cx="7.5" cy="4.5" r="1.8" fill="#fff" />
                            <circle cx="10.5" cy="9" r="1.8" fill="#fff" />
                          </svg>
                        ) : lines ? (
                          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                            <path d="M2 11l4-6 3 4 3-6" />
                          </svg>
                        ) : null}
                      </button>
                      {sub(h)}
                      <Popup open={!!menu} at={menu ?? undefined} onClose={closeMenu} className="w-60 px-3 pb-3 pt-2 not-italic">
                        <TableSwitch label="Points" on={points} onChange={(v) => onStyle({ points: v })} />
                        <TableSwitch label="Lines" on={lines} onChange={(v) => onStyle({ lines: v })} />
                        <div className="mt-2 flex gap-1.5 border-t border-[color:var(--calc-line)] pt-2.5" role="radiogroup" aria-label="Color">
                          {palette.map((p, k) => (
                            <button
                              key={p}
                              type="button"
                              role="radio"
                              aria-checked={colorIndex === k}
                              aria-label={`Color ${k + 1}`}
                              onClick={() => onStyle({ color: String(k) })}
                              className={cn("h-7 flex-1 rounded-[4px]", colorIndex === k && "ring-2 ring-[color:var(--calc-ink)] ring-offset-1")}
                              style={{ background: p }}
                            />
                          ))}
                        </div>
                        <p className="mt-3 border-t border-[color:var(--calc-line)] pt-2.5 text-[13px] font-semibold">Add regression</p>
                        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                          {(
                            [
                              ["linear", "Linear"],
                              ["quadratic", "Quadratic"],
                              ["exponential", "Exponential"],
                            ] as const
                          ).map(([k, label]) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => {
                                setMenu(null);
                                onRegression(k);
                              }}
                              className="rounded-[4px] border border-[color:var(--calc-line)] bg-[image:var(--calc-btn)] px-1 py-1.5 text-[12px] font-semibold text-[color:var(--calc-ink)] hover:brightness-95"
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </Popup>
                    </span>
                  ) : (
                    sub(h)
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells.map((cr, r) => (
              <tr key={r}>
                {cr.map((v, c) => (
                  <td key={c} data-cell={`${r}-${c}`} className={cn("qt-cell border-b border-[color:var(--calc-line)] px-2 py-0.5", c === 0 && "border-r border-r-[color:var(--calc-ink)]")}>
                    <MathInput
                      value={v}
                      onChange={(latex) => set(r, c, latex)}
                      onFocus={() => onCellFocus(() => down(r, c))}
                      onEnter={() => down(r, c)}
                      onMoveOut={(d) => (d === "up" ? r > 0 && focusCell(r - 1, c) : down(r, c))}
                      register={register}
                      label={`${sub(row.headers[c])} row ${r + 1}`}
                      className="min-h-[28px]"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        aria-label={`Delete table ${n}`}
        onClick={onDelete}
        className="absolute right-1.5 top-2 rounded p-1 text-[color:var(--calc-row-ink)] opacity-0 hover:text-[color:var(--calc-ink)] focus:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <path d="M5 5l14 14M19 5L5 19" />
        </svg>
      </button>
    </div>
  );
}

function TableSwitch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between py-1.5 text-[14px]">
      {label}
      <span className={cn("relative h-5 w-9 rounded-full transition-colors", on ? "bg-pine" : "bg-[color:var(--calc-key2-bd)]")}>
        <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-[left]", on ? "left-[18px]" : "left-0.5")} />
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- graph

export type GraphControls = { fit: (pts: [number, number][]) => void };

function GraphView({
  controls,
  items,
  rows,
  selected,
  onSelect,
  theme,
  visible,
  settings,
}: {
  items: { color: string; graphs: Graphable[]; selected: boolean }[];
  rows: Row[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  theme: "light" | "dark";
  visible: boolean;
  settings: {
    angle: AngleMode;
    setAngle: (a: AngleMode) => void;
    grid: boolean;
    setGrid: (b: boolean) => void;
    numbers: boolean;
    setNumbers: (b: boolean) => void;
  };
  controls: Ref<GraphControls>;
}) {
  const [wrench, setWrench] = useState(false);
  /** The view was zoomed or dragged: the home button brings back the first view. */
  const [moved, setMoved] = useState(false);
  const closeWrench = useCallback(() => setWrench(false), []);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  /** units per pixel and the centre: the view follows the box's size */
  const [cam, setCam] = useState({ cx: 0, cy: 0, upp: 0 });
  const [pois, setPois] = useState<Poi[]>([]);
  const [tag, setTag] = useState<{ x: number; y: number } | null>(null);
  const drawn = useRef<Drawn[]>([]);
  const gesture = useRef<{
    pointers: Map<number, { x: number; y: number }>;
    start: { x: number; y: number };
    moved: boolean;
    trace: Graphable | null;
    pinch: number | null;
  }>({
    pointers: new Map(),
    start: { x: 0, y: 0 },
    moved: false,
    trace: null,
    pinch: null,
  });
  const [settling, setSettling] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = el.clientHeight;
      setSize({ w, h });
      setCam((c) => (c.upp || !w ? c : { cx: 0, cy: 0, upp: 20 / w }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view: View = useMemo(() => {
    const { w, h } = size;
    return {
      xmin: cam.cx - (cam.upp * w) / 2,
      xmax: cam.cx + (cam.upp * w) / 2,
      ymin: cam.cy - (cam.upp * h) / 2,
      ymax: cam.cy + (cam.upp * h) / 2,
    };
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
    const bg = getComputedStyle(c).getPropertyValue("--gb-paper").trim() || (theme === "dark" ? "#141416" : "#ffffff");
    const raf = requestAnimationFrame(() => {
      drawn.current = render(ctx, view, size.w, size.h, items, pois, tag, {
        bg,
        ...THEMES[theme],
        grid: settings.grid,
        numbers: settings.numbers,
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [items, view, size, pois, tag, theme, visible, cam.upp, settings.grid, settings.numbers]);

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

  const toPlane = (x: number, y: number) => ({
    x: view.xmin + (x / size.w) * (view.xmax - view.xmin),
    y: view.ymax - (y / size.h) * (view.ymax - view.ymin),
  });
  const toPx = (x: number, y: number) => ({
    x: ((x - view.xmin) / (view.xmax - view.xmin)) * size.w,
    y: size.h - ((y - view.ymin) / (view.ymax - view.ymin)) * size.h,
  });

  // The table's magnifier: show all its points with some room around them.
  useImperativeHandle(
    controls,
    () => ({
      fit(pts) {
        if (!pts.length || !size.w || !size.h) return;
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        if (x1 - x0 < 1e-9) [x0, x1] = [x0 - 1, x1 + 1];
        if (y1 - y0 < 1e-9) [y0, y1] = [y0 - 1, y1 + 1];
        setMoved(true);
        setCam({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, upp: Math.max((x1 - x0) / size.w, (y1 - y0) / size.h) * 1.35 });
      },
    }),
    [size.w, size.h],
  );

  const zoom = useCallback((factor: number, at?: { x: number; y: number }) => {
    setMoved(true);
    setCam((c) => {
      if (!at) return { ...c, upp: Math.min(1e6, Math.max(1e-6, c.upp * factor)) };
      const upp = Math.min(1e6, Math.max(1e-6, c.upp * factor));
      return {
        cx: at.x + (c.cx - at.x) * (upp / c.upp),
        cy: at.y + (c.cy - at.y) * (upp / c.upp),
        upp,
      };
    });
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setMoved(true);
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left,
        y = e.clientY - r.top;
      setCam((c) => {
        const upp = Math.min(1e6, Math.max(1e-6, c.upp * Math.exp(e.deltaY * 0.0015)));
        const px0 = c.cx + (x - r.width / 2) * c.upp,
          py0 = c.cy - (y - r.height / 2) * c.upp;
        return {
          cx: px0 + (c.cx - px0) * (upp / c.upp),
          cy: py0 + (c.cy - py0) * (upp / c.upp),
          upp,
        };
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const local = (e: RPointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** A key point (gray dot) within reach of a screen position. */
  const poiNear = (sx: number, sy: number, reach = 12) =>
    pois
      .map((q) => ({ q, d: Math.hypot(toPx(q.x, q.y).x - sx, toPx(q.x, q.y).y - sy) }))
      .filter((h) => h.d < reach)
      .sort((a, b) => a.d - b.d)[0]?.q;

  const traceAt = (g: Graphable, x: number) => {
    if (g.type !== "fx") return;
    const p = toPlane(x, 0);
    const y = g.f(p.x);
    if (!Number.isFinite(y)) return;
    // passing over a gray dot stops on it, with its exact value (like Desmos): (2, 5), not (2.0579, 4.9421)
    const at = toPx(p.x, y);
    const dot = poiNear(at.x, at.y, 8);
    setTag(dot ? { x: dot.x, y: dot.y } : { x: snap(p.x), y: snap(y) });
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
    // pressing on a gray dot shows its exact value, even on the selected curve
    const dot = poiNear(p.x, p.y);
    if (dot) {
      setTag({ x: dot.x, y: dot.y });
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
    setMoved(true);
    setCam((c) => ({
      ...c,
      cx: c.cx - (p.x - prev.x) * c.upp,
      cy: c.cy + (p.y - prev.y) * c.upp,
    }));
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
    const hit = poiNear(p.x, p.y);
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
      <div ref={box} className="absolute inset-0 touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="img" aria-label="Graph">
        <canvas ref={canvas} className="block h-full w-full" />
      </div>
      <div className="absolute right-2 top-2 flex flex-col items-end gap-1.5">
        <div className="relative">
          <GraphButton label="Graph settings" pressed={wrench} onClick={() => setWrench((w) => !w)}>
            <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.1-.4-.4-2.1z" />
          </GraphButton>
          <Popup open={wrench} onClose={closeWrench} className="right-0 top-10 w-52 px-3 py-2.5">
            <div className="flex overflow-hidden rounded-[4px] border border-[color:var(--calc-line)] text-[13px]">
              {(["rad", "deg"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={settings.angle === a}
                  onClick={() => settings.setAngle(a)}
                  className={cn("flex-1 py-1.5", settings.angle === a ? "bg-pine text-pine-ink" : "hover:bg-mist")}
                >
                  {a === "rad" ? "Radians" : "Degrees"}
                </button>
              ))}
            </div>
            {(
              [
                ["Grid", settings.grid, settings.setGrid],
                ["Axis numbers", settings.numbers, settings.setNumbers],
              ] as const
            ).map(([label, on, set]) => (
              <label key={label} className="mt-2.5 flex cursor-pointer items-center gap-2 text-[14px]">
                <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-4 w-4 accent-[var(--gb-pine)]" />
                {label}
              </label>
            ))}
          </Popup>
        </div>
        <div className="flex flex-col overflow-hidden rounded-[4px] border border-[color:var(--calc-line)] shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
          <GraphButton label="Zoom in" joined onClick={() => zoom(1 / 1.6)}>
            <path d="M12 6v12M6 12h12" />
          </GraphButton>
          <GraphButton label="Zoom out" joined onClick={() => zoom(1.6)}>
            <path d="M6 12h12" />
          </GraphButton>
        </div>
        {moved ? (
          <GraphButton
            label="Default view"
            onClick={() => {
              setMoved(false);
              setCam({ cx: 0, cy: 0, upp: 20 / Math.max(size.w, 1) });
            }}
          >
            <path d="M4 11l8-7 8 7M6 10v10h12V10" />
          </GraphButton>
        ) : null}
      </div>
    </div>
  );
}

function GraphButton({ label, onClick, children, pressed, joined }: { label: string; onClick: () => void; children: ReactNode; pressed?: boolean; joined?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={pressed}
      onClick={onClick}
      className={cn(
        "flex h-[35px] w-[35px] items-center justify-center bg-[image:var(--calc-btn)] text-[color:var(--calc-ink)] hover:brightness-95",
        joined ? "border-b border-[color:var(--calc-line)] last:border-b-0" : "rounded-[4px] border border-[color:var(--calc-line)] shadow-[0_1px_2px_rgb(0_0_0/0.1)]",
        pressed && "ring-2 ring-inset ring-pine",
      )}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}
