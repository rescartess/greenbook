"use client";

import { useEffect } from "react";

/**
 * Winter decorations float when the pointer or a finger touches them (owner request 5 Dec 2026:
 * "make them floating when cursor touches them").
 *
 * Decorations never take clicks (`pointer-events: none`), so they can't use :hover. Instead one
 * passive listener watches the pointer and checks it against every `[data-float]` box:
 * - `data-float="lift"`: the piece lifts, leans and drifts a little away from the pointer, bobs
 *   while it is touched (`data-floating`, CSS `.wm-bobber`) and floats back down after.
 * - `data-float="swing"`: things on a thread swing away from the pointer and settle back.
 * - `data-float="behind"`: pieces of the background scene; they only react where no card, menu or
 *   button covers them.
 * Reads come before writes, at most once per frame. Only in Winter; nothing for less motion.
 */

const COVERS = ".rp-card, aside, header, nav, a, button, input, textarea, select, label, [role='dialog']";
const LINGER_MS = 650;

export function FloatOnTouch() {
  useEffect(() => {
    const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const opts: AddEventListenerOptions = { passive: true };
    const touched = new Map<HTMLElement | SVGElement, number>();
    let px = -1e4;
    let py = -1e4;
    let queued = false;
    let sweep = 0;

    const release = (el: HTMLElement | SVGElement) => {
      el.style.removeProperty("translate");
      el.style.removeProperty("rotate");
      el.removeAttribute("data-floating");
      touched.delete(el);
    };

    const check = () => {
      queued = false;
      const root = document.documentElement;
      if (root.dataset.design !== "winter" || lessMotion.matches) return;
      const now = performance.now();
      const hits: { el: HTMLElement | SVGElement; r: DOMRect }[] = [];
      let top: Element | null | undefined;
      for (const el of document.querySelectorAll<HTMLElement | SVGElement>("[data-float]")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (px < r.left - 4 || px > r.right + 4 || py < r.top - 4 || py > r.bottom + 4) continue;
        if (el.dataset.float === "behind") {
          top ??= document.elementFromPoint(px, py);
          if (top?.closest(COVERS)) continue;
        }
        hits.push({ el, r });
      }
      for (const { el, r } of hits) {
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const nx = Math.max(-1, Math.min(1, (cx - px) / Math.max(12, r.width / 2)));
        const ny = Math.max(-1, Math.min(1, (cy - py) / Math.max(12, r.height / 2)));
        if (el.dataset.float === "swing") {
          el.style.rotate = `${(-nx * 14).toFixed(1)}deg`;
        } else {
          const lift = Math.min(14, 6 + r.height * 0.08);
          el.style.translate = `${(nx * 7).toFixed(1)}px ${(ny * 3 - lift).toFixed(1)}px`;
          el.style.rotate = `${(nx * 5).toFixed(1)}deg`;
        }
        el.setAttribute("data-floating", "");
        touched.set(el, now);
      }
      if (touched.size && !sweep) sweep = window.setInterval(settle, 200);
    };

    /** Let go of pieces the pointer left a moment ago. */
    const settle = () => {
      const now = performance.now();
      for (const [el, t] of touched) if (now - t > LINGER_MS || !el.isConnected) release(el);
      if (!touched.size) {
        window.clearInterval(sweep);
        sweep = 0;
      }
    };

    const onPointer = (e: PointerEvent) => {
      px = e.clientX;
      py = e.clientY;
      if (!queued) {
        queued = true;
        requestAnimationFrame(check);
      }
    };

    window.addEventListener("pointermove", onPointer, opts);
    window.addEventListener("pointerdown", onPointer, opts);
    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.clearInterval(sweep);
      for (const el of [...touched.keys()]) release(el);
    };
  }, []);
  return null;
}
