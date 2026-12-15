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
    turnPage(next === currentDesign() ? null : apply);
  };
  return { design, setDesign };
}

/**
 * Switching designs turns the page like a book (owner request 30 Nov 2026: "a smooth animation,
 * almost like a page opening"): the browser takes a picture of the page, the new design is put in
 * place underneath, and the old picture swings away from its left edge (CSS: `data-page-turn` in
 * globals.css). Browsers without page transitions, and people who ask for less motion, get the new
 * design at once. While the page turns (under a second) the page doesn't take clicks.
 */
function turnPage(change: (() => void) | null) {
  if (!change) return;
  const root = document.documentElement;
  const doc = document as Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } };
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (typeof doc.startViewTransition !== "function" || calm || root.hasAttribute("data-page-turn")) {
    change();
    return;
  }
  root.setAttribute("data-page-turn", "");
  try {
    doc
      .startViewTransition(change)
      .finished.catch(() => {})
      .finally(() => root.removeAttribute("data-page-turn"));
  } catch {
    root.removeAttribute("data-page-turn");
    change();
  }
}
