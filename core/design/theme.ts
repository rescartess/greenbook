"use client";

import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

function currentTheme(): Theme {
  const set = document.documentElement.getAttribute("data-theme");
  if (set === "light" || set === "dark") return set;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onChange);
  };
}

/** The light/dark theme in use, and a way to switch it. The choice is remembered on this device. */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const theme = useSyncExternalStore<Theme>(subscribe, currentTheme, () => "light");
  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Storage can be blocked (private mode); the theme still changes for this visit.
    }
  };
  return { theme, toggle };
}

/** The QuantumTest designs a student can pick for the pages around the exam (see app/globals.css). */
/** Midnight (owner request 15 Dec 2026) is night only and the default for new visitors. */
/** In the order the picker shows them (owner, 16 Dec 2026); "study" is Nerd and "default" is Blue. */
export const DESIGNS = ["midnight", "strawberry", "winter", "study", "premium", "default"] as const;
export type Design = (typeof DESIGNS)[number];

/** Designs with no light mode: Midnight, and Winter since 16 Dec 2026 (THEME_SCRIPT knows them too). */
export const isNightOnly = (d: Design) => d === "midnight" || d === "winter";

function currentDesign(): Design {
  const set = document.documentElement.getAttribute("data-design");
  return (DESIGNS as readonly string[]).includes(set ?? "") ? (set as Design) : "default";
}

function subscribeDesign(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-design"] });
  return () => observer.disconnect();
}

/** The design in use, and a way to switch it. The choice is remembered on this device. */
export function useDesign(): { design: Design; setDesign: (d: Design) => void } {
  const design = useSyncExternalStore<Design>(subscribeDesign, currentDesign, () => "default");
  const setDesign = (next: Design) => {
    const root = document.documentElement;
    const apply = () => {
      if (next === "default") root.removeAttribute("data-design");
      else root.setAttribute("data-design", next);
      // Midnight and Winter are night only; the other designs go back to the light/dark the student chose.
      if (isNightOnly(next)) root.setAttribute("data-theme", "dark");
      else {
        let saved: string | null = null;
        try {
          saved = localStorage.getItem("theme");
        } catch {
          // Storage can be blocked; keep the theme as it is.
        }
        if (saved === "light" || saved === "dark") root.setAttribute("data-theme", saved);
        else if (saved === "system") root.removeAttribute("data-theme");
      }
    };
    try {
      localStorage.setItem("design", next);
    } catch {
      // Storage can be blocked (private mode); the design still changes for this visit.
    }
    turnPage(next === currentDesign() ? null : apply, effectFor(next));
  };
  return { design, setDesign };
}

/**
 * Switching designs plays an effect chosen by the design being switched to (owner requests 20 Dec 2026, from the
 * gallery at animation-gallery-xi.vercel.app): Midnight gets the fall into a black hole (the gallery's "blooming ink
 * drift": the old page spins into a glowing black hole, the dark swallows the screen and Midnight blooms out of it),
 * every other design, Winter included, gets "glass lens pulse". (That night Winter had "electric arc surge" and
 * Midnight "hyperspace light warp" for a few minutes; in git history.) Our own versions, made with the browser's page
 * transitions: the browser keeps a picture of the old page, the new design is put in place under it, and CSS
 * (globals.css, "Switching designs") moves, masks and shades the two pictures, with one extra glowing layer
 * (`.qt-fx`). No screenshots are taken by us and no WebGL runs, so it costs nothing before or after the switch. The
 * effect starts where the student pressed (the design chip). Browsers without page transitions, and people who ask
 * for less motion, get the new design at once. While it plays (about a second) the page doesn't take clicks.
 */
type Effect = "lens" | "ink";

function effectFor(design: Design): Effect {
  return design === "midnight" ? "ink" : "lens";
}

/** Where the student last pressed, so the effect can start there. */
let pressed: { x: number; y: number; at: number } | null = null;
if (typeof window !== "undefined") {
  window.addEventListener(
    "pointerdown",
    (e) => {
      pressed = { x: e.clientX, y: e.clientY, at: performance.now() };
    },
    { capture: true, passive: true },
  );
}

function turnPage(change: (() => void) | null, effect: Effect) {
  if (!change) return;
  const root = document.documentElement;
  const doc = document as Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } };
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (typeof doc.startViewTransition !== "function" || calm || root.hasAttribute("data-qt-fx")) {
    change();
    return;
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  const near = pressed && performance.now() - pressed.at < 1500 ? pressed : null;
  const x = near ? near.x : w / 2;
  const y = near ? near.y : h / 2;
  const reach = Math.ceil(Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y)));
  root.style.setProperty("--qt-fx-x", `${Math.round(x)}px`);
  root.style.setProperty("--qt-fx-y", `${Math.round(y)}px`);
  root.style.setProperty("--qt-fx-reach", `${reach}px`);
  // The glowing layers are 600 px circles that only grow (a transform, which the graphics chip does on its own);
  // k is how much they must grow for their edge to reach the farthest corner.
  root.style.setProperty("--qt-fx-k", String(reach / 300));
  root.setAttribute("data-qt-fx", effect);
  let layer: HTMLDivElement | null = null;
  const done = () => {
    layer?.remove();
    root.removeAttribute("data-qt-fx");
    for (const k of ["--qt-fx-x", "--qt-fx-y", "--qt-fx-reach", "--qt-fx-k"]) root.style.removeProperty(k);
  };
  try {
    doc
      .startViewTransition(() => {
        change();
        // The glow of the effect lives in the new page (so it moves while the pictures move) and is gone at the end.
        layer = document.createElement("div");
        layer.className = `qt-fx qt-fx-${effect}`;
        layer.setAttribute("aria-hidden", "true");
        (document.querySelector(".gb-colors.min-h-dvh") ?? document.body).appendChild(layer);
      })
      .finished.catch(() => {})
      .finally(done);
  } catch {
    done();
    change();
  }
}

/**
 * False while a design switch is playing. The scenes wait for it before their heavy first work (Midnight's Earth
 * loads its maps onto the graphics chip, Winter draws its northern lights): done during the switch, that work
 * made the effect stutter (owner, 20 Dec 2026: "animations are kinda not smooth and look heavy").
 */
export function useDesignSettled(): boolean {
  return useSyncExternalStore(subscribeSwitch, () => !document.documentElement.hasAttribute("data-qt-fx"), () => true);
}

function subscribeSwitch(onChange: () => void) {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-qt-fx"] });
  return () => mo.disconnect();
}
