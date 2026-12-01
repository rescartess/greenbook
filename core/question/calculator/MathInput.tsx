"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { MathfieldElement } from "mathlive";

/**
 * One math typing box (MathLive): typing "/" makes a fraction, "^" a power, "sqrt" a root, "x1" becomes
 * x₁, like Desmos. Its LaTeX goes to `onChange`. MathLive's own menu, keyboard toggle and sounds are off;
 * the calculator has its own keypad.
 */

let ready: Promise<typeof import("mathlive")> | null = null;
/** Set once MathLive has loaded, so later boxes appear at once (typing after Enter lands in the new row). */
let loaded: typeof import("mathlive") | null = null;
export function loadMathLive() {
  ready ??= import("mathlive").then((m) => {
    m.MathfieldElement.fontsDirectory = "/mathlive/fonts";
    m.MathfieldElement.soundsDirectory = null;
    loaded = m;
    return m;
  });
  return ready;
}

/**
 * The box that was just given the cursor. MathLive takes about 100 ms to move the browser's focus to a
 * new box; keys typed in that gap would land in the old one, so they are passed on to this box instead.
 */
let pending: MathfieldElement | null = null;
const SHORTCUTS: Record<string, string> = {
  mean: "\\operatorname{mean}",
  median: "\\operatorname{median}",
  stdev: "\\operatorname{stdev}",
  stdevp: "\\operatorname{stdevp}",
  nCr: "\\operatorname{nCr}",
  nPr: "\\operatorname{nPr}",
  abs: "\\left|#?\\right|",
  sqrt: "\\sqrt{#?}",
  cbrt: "\\sqrt[3]{#?}",
  pi: "\\pi",
  theta: "\\theta",
  "<=": "\\le",
  ">=": "\\ge",
  "~": "\\sim",
  ans: "\\operatorname{ans}",
};
for (const v of ["x", "y"])
  for (let d = 1; d <= 9; d++) SHORTCUTS[`${v}${d}`] = `${v}_{${d}}`;

export function MathInput({
  value,
  onChange,
  onFocus,
  onEnter,
  onDeleteEmpty,
  onMoveOut,
  register,
  placeholder,
  label,
  className,
  autoFocus,
}: {
  value: string;
  onChange: (latex: string) => void;
  onFocus?: () => void;
  onEnter?: () => void;
  onDeleteEmpty?: () => void;
  onMoveOut?: (dir: "up" | "down") => void;
  /** Hands the field to the keypad so its keys type here. */
  register?: (mf: MathfieldElement | null) => void;
  placeholder?: string;
  label: string;
  className?: string;
  /** Take the cursor as soon as the box exists (a row just added). */
  autoFocus?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mf = useRef<MathfieldElement | null>(null);
  /** What the box last reported; a `value` equal to it is just React catching up, not a new value. */
  const emitted = useRef(value);
  const handlers = useRef({
    onChange,
    onFocus,
    onEnter,
    onDeleteEmpty,
    onMoveOut,
    register,
  });
  useEffect(() => {
    handlers.current = {
      onChange,
      onFocus,
      onEnter,
      onDeleteEmpty,
      onMoveOut,
      register,
    };
  });

  const focusFirst = useRef(autoFocus);
  useLayoutEffect(() => {
    let gone = false;
    const make = ({ MathfieldElement }: typeof import("mathlive")) => {
      if (gone || !host.current) return;
      const el = new MathfieldElement();
      el.setAttribute("math-virtual-keyboard-policy", "manual");
      el.setAttribute("aria-label", label);
      if (placeholder) el.setAttribute("placeholder", placeholder);
      el.className = "qt-mathfield";
      // MathLive's settings can only be changed once the box is on the page
      host.current.appendChild(el);
      el.mathVirtualKeyboardPolicy = "manual";
      el.smartFence = true;
      el.smartSuperscript = true;
      el.inlineShortcuts = { ...el.inlineShortcuts, ...SHORTCUTS };
      el.value = value;
      el.addEventListener("input", () => {
        emitted.current = el.value;
        handlers.current.onChange(el.value);
      });
      el.addEventListener("focus", () => {
        handlers.current.onFocus?.();
        handlers.current.register?.(el);
      });
      // Enter is caught before MathLive sees it (capture), so MathLive doesn't take the cursor back
      // from the row that Enter just made.
      el.addEventListener(
        "keydown",
        (e) => {
          if (
            pending &&
            pending !== el &&
            pending.isConnected &&
            pending.hasFocus() &&
            e.key.length === 1 &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey
          ) {
            e.preventDefault();
            e.stopPropagation();
            pending.executeCommand([
              "typedText",
              e.key,
            ] as unknown as Parameters<MathfieldElement["executeCommand"]>[0]);
            return;
          }
          if (e.key !== "Enter") return;
          e.preventDefault();
          e.stopPropagation();
          handlers.current.onEnter?.();
        },
        true,
      );
      el.addEventListener("focusin", () => {
        if (pending === el) pending = null;
      });
      // Was the box already empty before this Backspace? (MathLive has removed the last character by
      // the time the event reaches us, and one Backspace must not also remove the row.)
      let emptyBefore = false;
      el.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Backspace") emptyBefore = !el.value;
        },
        true,
      );
      el.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && emptyBefore && !el.value) {
          e.preventDefault();
          handlers.current.onDeleteEmpty?.();
        }
      });
      el.addEventListener("move-out", (e) => {
        const d = (e as CustomEvent<{ direction: string }>).detail.direction;
        if (d === "upward" || d === "downward") {
          e.preventDefault();
          handlers.current.onMoveOut?.(d === "upward" ? "up" : "down");
        }
      });
      // MathLive's own menu: hidden (no menu items)
      el.menuItems = [];
      mf.current = el;
      if (focusFirst.current) {
        pending = el;
        giveCursor(el);
        // A brand-new box can miss that first focus while it sets itself up; try again next frame.
        requestAnimationFrame(() => {
          if (!gone && document.activeElement !== el) giveCursor(el);
        });
      }
    };
    if (loaded) make(loaded);
    else loadMathLive().then(make);
    return () => {
      gone = true;
      mf.current?.remove();
      mf.current = null;
    };
    // The field is made once; later value changes are pushed in below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = mf.current;
    if (!el || value === emitted.current) return;
    emitted.current = value;
    if (el.value !== value) el.setValue(value, { silenceNotifications: true });
  }, [value]);

  return <div ref={host} className={className} />;
}

/** Focus a row's field from outside (after adding a row, or moving with the arrows). */
export function focusField(container: HTMLElement | null) {
  const el = container?.querySelector("math-field") as MathfieldElement | null;
  if (el) giveCursor(el);
}

/**
 * Really move the browser's cursor into a box. MathLive's focus() does nothing when the box still
 * believes it has the cursor (after a click on a button elsewhere, for example), so the keys then went
 * to that button and were lost. Blurring first makes MathLive take the cursor for real.
 */
export function giveCursor(el: MathfieldElement) {
  if (document.activeElement !== el) el.blur();
  el.focus();
}
