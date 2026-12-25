"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";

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

/** On <html> while a screen that covers the window has its own light/dark switch (the review of finished questions). */
const OWN_THEME = "data-qt-own-theme";

/**
 * Midnight's and Winter's scenes keep the page dark with this while they are on (their switch is hidden). They stand
 * back while a screen with its own light/dark covers the page. Returns the clean-up.
 */
export function keepNight(design: Design): () => void {
  const root = document.documentElement;
  const keepDark = () => {
    if (root.getAttribute("data-design") === design && root.getAttribute("data-theme") !== "dark" && !root.hasAttribute(OWN_THEME))
      root.setAttribute("data-theme", "dark");
  };
  keepDark();
  const mo = new MutationObserver(keepDark);
  mo.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-design", OWN_THEME] });
  return () => mo.disconnect();
}

/** What the student last picked on such a screen over a night-only design, so the next one opens the same way. */
let ownTheme: Theme | null = null;

/**
 * For a screen that covers the window and has a light/dark switch: the switch works there in every design, also over
 * Midnight and Winter, whose own pages stay dark (owner request 25 Dec 2026). Closing the screen brings the night back.
 */
export function useOwnTheme() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute(OWN_THEME, "");
    if (ownTheme && isNightOnly(currentDesign())) root.setAttribute("data-theme", ownTheme);
    return () => {
      if (isNightOnly(currentDesign())) {
        ownTheme = currentTheme();
        root.setAttribute("data-theme", "dark");
      }
      root.removeAttribute(OWN_THEME);
    };
  }, []);
}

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
    turnPage(next === currentDesign() ? null : apply, effectFor(next), next);
  };
  return { design, setDesign };
}

/**
 * Switching designs plays "glass lens pulse" from the gallery at animation-gallery-xi.vercel.app, and a fall into a
 * black hole for Midnight (owner, 20 Dec 2026). Our own versions, made with the browser's page transitions: the
 * browser keeps a picture of the old page, the new design is put in place under it, and CSS (globals.css,
 * "Switching designs") opens it in a growing circle with a glass ring, or lets the black hole swallow the screen
 * (`.qt-fx`). No screenshots are taken by us and no WebGL runs, so it costs nothing before or after the switch. The
 * effect starts where the student pressed (the design chip). Browsers without page transitions, and people who ask
 * for less motion, get the new design at once. While it plays (about a second) the page doesn't take clicks.
 *
 * The new design is shown only once it is ready: its pictures are fetched and decoded first (`designPictures`; at
 * most 0.9 s, and instant once they are cached), and inside the switch the page is given a moment to draw its scene
 * before the browser starts showing it. The old page is never changed while it plays.
 *
 * Strawberry and Winter open onto their landscape first (`data-qt-bare`), and the side menu, the cards and the
 * phone's tab bar fade in the moment the lens is done (`arrive`). Why: Safari cannot draw frosted glass while a
 * page transition is revealing the page. In the owner's screen recording (Safari on his Mac, 20 Dec 2026, read
 * frame by frame) every card and the side menu of these two designs was drawn from nothing again on almost every
 * frame, so they blinked in and out for the whole second ("appearing, disappearing ... the page is literally
 * shaking"), while the sky, the land and the stickers stayed whole in every frame, and so did everything once the
 * transition had ended. Taking the blur out of the glass (blur 0, an hour earlier) changed nothing. So nothing
 * frosted is on the page while the lens plays; it arrives right after, on an ordinary page. Midnight's black hole
 * never showed this: it moves nothing but transforms and opacity. Looked at in a real Safari as well (27.2, on one
 * of GitHub's Macs, filmed off its screen): the lens opens onto the landscape and the page arrives whole.
 */
type Effect = "lens" | "ink";

/** Midnight falls into a black hole (owner, 20 Dec 2026: "the midnight mode was fine"); the others get the lens. */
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

/** The pictures a design's page paints, so they can be ready before it is shown. */
function designPictures(design: Design): string[] {
  const dpr = window.devicePixelRatio || 1;
  if (design === "winter") {
    const snow = Math.max(window.innerWidth, 1180) * dpr > 1920 ? "4k" : "2k";
    return [`/winter/snowfield-${snow}.webp`, "/winter/snowfield-light.webp", "/winter/icicles.webp", "/winter/icicles-s.webp", "/winter/fir.webp", "/winter/frost-pill.webp"];
  }
  if (design === "strawberry") {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("theme");
    } catch {
      // Storage can be blocked; go by the device's setting.
    }
    const night = saved === "dark" || (saved !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    const size = window.innerWidth >= 1100 || dpr >= 1.5 ? "4k" : "2k";
    return [`/strawberry/field-${night ? "night" : "day"}-${size}.webp`, night ? "/strawberry/milky-way.webp" : "/strawberry/clouds.webp"];
  }
  return [];
}

function ready(design: Design): Promise<unknown> {
  const pictures = designPictures(design).map((src) => {
    const img = new Image();
    img.src = src;
    return img.decode().catch(() => {});
  });
  return Promise.race([Promise.all(pictures), new Promise((done) => window.setTimeout(done, 900))]);
}

/** Counts the presses, so that only the newest one is played once its pictures are ready. */
let turn = 0;

function turnPage(change: (() => void) | null, effect: Effect, design: Design) {
  // Every press counts, also one on the design already showing: it calls off a switch still waiting for its pictures
  // (two quick presses used to end on the first design while the second was the one saved).
  const mine = ++turn;
  if (!change) return;
  const root = document.documentElement;
  const doc = document as Document & { startViewTransition?: (update: () => void | Promise<void>) => { finished: Promise<void> } };
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (typeof doc.startViewTransition !== "function" || calm || root.hasAttribute("data-qt-fx")) {
    change();
    return;
  }
  void ready(design).then(() => {
    if (mine === turn) play(change, effect, doc, design === "strawberry" || design === "winter");
  });
}

function play(
  change: () => void,
  effect: Effect,
  doc: Document & { startViewTransition?: (update: () => void | Promise<void>) => { finished: Promise<void> } },
  bare: boolean,
) {
  const root = document.documentElement;
  if (typeof doc.startViewTransition !== "function" || root.hasAttribute("data-qt-fx")) {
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
  const focused = document.activeElement;
  let layer: HTMLDivElement | null = null;
  let guard = 0;
  let over = false;
  let applied = false;
  const apply = () => {
    if (applied) return;
    applied = true;
    change();
  };
  const done = () => {
    if (over) return;
    over = true;
    window.clearTimeout(guard);
    layer?.remove();
    root.removeAttribute("data-qt-fx");
    for (const k of ["--qt-fx-x", "--qt-fx-y", "--qt-fx-reach", "--qt-fx-k"]) root.style.removeProperty(k);
    apply();
    arrive(focused);
  };
  // A safety net, never needed so far: if the browser doesn't play the effect or doesn't say that it has ended,
  // the switch is finished here, so the page can never stay hidden or stuck in the middle of a switch.
  guard = window.setTimeout(done, 8000);
  try {
    doc
      .startViewTransition(async () => {
        if (over) return;
        // Set only now, after the browser has its picture of the old page, so only the new page is affected.
        if (bare) root.setAttribute("data-qt-bare", "");
        window.clearTimeout(guard);
        guard = window.setTimeout(done, 5000);
        apply();
        // The glow of the effect lives in the new page (so it moves while the pictures move) and is gone at the end.
        layer = document.createElement("div");
        layer.className = `qt-fx qt-fx-${effect}`;
        layer.setAttribute("aria-hidden", "true");
        (document.querySelector(".gb-colors.min-h-dvh") ?? document.body).appendChild(layer);
        // A moment for the page to put the new design's scene in place (React draws it after the change); the old
        // page stays on screen, still, until then.
        await new Promise((done) => window.setTimeout(done, 60));
      })
      .finished.catch(() => {})
      .finally(done);
  } catch {
    done();
  }
}

/** What waits for the lens in Strawberry and Winter (hidden by `data-qt-bare` in globals.css; keep the two alike). */
const ARRIVING = ".gb-colors.min-h-dvh > :is(main, aside[data-side-menu], .qt-tabbar)";

/**
 * The lens has opened onto Strawberry's or Winter's landscape: now the side menu, the page and the tab bar fade
 * in. Only their opacity changes (the graphics chip does that by itself), and the page is an ordinary page again,
 * so Safari draws the frosted cards whole. Does nothing after any other switch.
 */
function arrive(focused: Element | null) {
  const root = document.documentElement;
  if (!root.hasAttribute("data-qt-bare")) return;
  for (const part of document.querySelectorAll<HTMLElement>(ARRIVING)) {
    try {
      part.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    } catch {
      // No animation: the part just shows.
    }
  }
  root.removeAttribute("data-qt-bare");
  // A hidden button can't keep the keyboard's place, so the browser took it away from the pressed chip: give it back
  // (only if it went nowhere else in the meantime).
  const lost = !document.activeElement || document.activeElement === document.body;
  if (lost && focused instanceof HTMLElement && focused !== document.body && focused.isConnected) focused.focus({ preventScroll: true });
}

/**
 * False while a design switch is playing. Midnight's Earth waits for it before its heavy first work (loading its
 * maps onto the graphics chip and starting its 30-a-second drawing); done during the switch, that made the effect
 * stutter (owner, 20 Dec 2026: "animations are kinda not smooth and look heavy").
 */
export function useDesignSettled(): boolean {
  return useSyncExternalStore(subscribeSwitch, () => !document.documentElement.hasAttribute("data-qt-fx"), () => true);
}

function subscribeSwitch(onChange: () => void) {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-qt-fx"] });
  return () => mo.disconnect();
}
