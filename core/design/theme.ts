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
 * Switching designs plays an effect chosen by the design being switched to (owner request 20 Dec 2026, from the
 * gallery at animation-gallery-xi.vercel.app): Winter gets "electric arc surge" (a jagged ring of lightning runs out
 * from where the student pressed, and the new design is behind it), Midnight gets "hyperspace light warp" (from the
 * middle of the screen, as if flying into the black hole: light streaks rush outward and the new design opens from
 * the centre), every other design gets "glass lens pulse". They replace the three effects taken in turn of 19 Dec
 * 2026 (lens, black hole ink, vortex; in git history). Our own versions, made with the browser's page transitions:
 * the browser keeps a picture of the old page, the new design is put in place under it, and CSS (globals.css,
 * "Switching designs") moves, masks and shades the two pictures, with one extra glowing layer (`.qt-fx`). No
 * screenshots are taken by us and no WebGL runs, so it costs nothing before or after the switch. Browsers without
 * page transitions, and people who ask for less motion, get the new design at once. While it plays (about a second)
 * the page doesn't take clicks.
 */
type Effect = "lens" | "arc" | "warp";

function effectFor(design: Design): Effect {
  if (design === "winter") return "arc";
  if (design === "midnight") return "warp";
  return "lens";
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

/**
 * The lightning for Winter's switch, drawn new each time so no two look the same: a jagged ring (its inside is
 * the hole the new design shows through, `--qt-arc-mask`) and two flickering frames of the bolt along its edge with
 * small branches (`--qt-arc-a`, `--qt-arc-b`). Drawn in a 200 x 200 box around the centre, the ring at radius 60 to
 * 75 (the branches reach out to about 96), so CSS can grow them to any size; the strokes keep their width in screen
 * pixels while the ring grows.
 */
function arcPictures(): Record<"--qt-arc-mask" | "--qt-arc-a" | "--qt-arc-b", string> {
  const N = 96;
  const ph = [0, 1, 2, 3].map(() => Math.random() * Math.PI * 2);
  const jag = (t: number) =>
    Math.sin(3 * t + ph[0]) * 0.45 + Math.sin(7 * t + ph[1]) * 0.3 + Math.sin(13 * t + ph[2]) * 0.17 + Math.sin(29 * t + ph[3]) * 0.08;
  const base = Array.from({ length: N }, (_, i) => {
    const t = (i / N) * Math.PI * 2;
    return { t, r: Math.min(75, Math.max(60, 68 + jag(t) * 4 + (Math.random() - 0.5) * 6)) };
  });
  const xy = (t: number, r: number) => `${(100 + Math.cos(t) * r).toFixed(2)} ${(100 + Math.sin(t) * r).toFixed(2)}`;
  const ring = (shake: number) => `M${base.map((p) => xy(p.t, p.r + (Math.random() - 0.5) * shake)).join("L")}Z`;
  const branches = () => {
    let d = "";
    for (let k = 0; k < 22; k++) {
      const p = base[Math.floor(Math.random() * N)];
      let t = p.t;
      let r = p.r;
      d += `M${xy(t, r)}`;
      for (let s = 0; s < 3; s++) {
        t += (Math.random() - 0.5) * 0.09;
        r += 3 + Math.random() * 4;
        d += `L${xy(t, r)}`;
        if (s === 1 && Math.random() < 0.5) d += `M${xy(t, r)}L${xy(t + (Math.random() - 0.5) * 0.12, r + 3)}M${xy(t, r)}`;
      }
    }
    return d;
  };
  const svg = (body: string) =>
    `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'>${body}</svg>`)}")`;
  const stroke = (d: string, w: number, c: string) =>
    `<path d='${d}' fill='none' stroke='${c}' stroke-width='${w}' stroke-linejoin='round' stroke-linecap='round' vector-effect='non-scaling-stroke'/>`;
  const bolt = () => {
    const edge = ring(3);
    const arms = branches();
    return svg(
      stroke(edge, 34, "rgba(60,120,255,0.22)") +
        stroke(edge, 12, "rgba(100,165,255,0.5)") +
        stroke(arms, 6, "rgba(100,165,255,0.4)") +
        stroke(edge, 4, "rgba(175,215,255,0.95)") +
        stroke(arms, 2, "rgba(195,228,255,0.95)") +
        stroke(edge, 1.8, "#ffffff") +
        stroke(arms, 1, "#ffffff"),
    );
  };
  return {
    "--qt-arc-mask": svg(`<path d='${ring(0)}' fill='#000'/>`),
    "--qt-arc-a": bolt(),
    "--qt-arc-b": bolt(),
  };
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
  // Midnight's warp always opens in the middle of the screen; the others start where the student pressed.
  const near = effect !== "warp" && pressed && performance.now() - pressed.at < 1500 ? pressed : null;
  const x = near ? near.x : w / 2;
  const y = near ? near.y : h / 2;
  const reach = Math.ceil(Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y)));
  root.style.setProperty("--qt-fx-x", `${Math.round(x)}px`);
  root.style.setProperty("--qt-fx-y", `${Math.round(y)}px`);
  root.style.setProperty("--qt-fx-reach", `${reach}px`);
  const pictures: Record<string, string> = effect === "arc" ? arcPictures() : {};
  for (const [k, v] of Object.entries(pictures)) root.style.setProperty(k, v);
  root.setAttribute("data-qt-fx", effect);
  let layer: HTMLDivElement | null = null;
  const done = () => {
    layer?.remove();
    root.removeAttribute("data-qt-fx");
    for (const k of ["--qt-fx-x", "--qt-fx-y", "--qt-fx-reach", ...Object.keys(pictures)]) root.style.removeProperty(k);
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
