"use client";

import { useEffect, useRef } from "react";
import type { HeroEngine } from "./engine";

/**
 * Puts the 3D hero (./engine) behind the hero's words. The sphere sits where the element marked
 * `data-sphere-slot` is, so the page's own layout decides its place and size on every screen. The scene
 * loads after the page shows, runs only while the hero is on screen, and takes its colors from the design.
 */
export function HeroScene() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    const hero = el?.closest("section");
    if (!el || !hero) return;
    let engine: HeroEngine | null = null;
    let cancelled = false;
    const cleanups: (() => void)[] = [];

    const start = async () => {
      const { createHeroEngine } = await import("./engine");
      if (cancelled) return;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      engine = createHeroEngine(el, {
        reducedMotion,
        small: window.innerWidth < 768,
        font: getComputedStyle(hero).fontFamily || "system-ui, sans-serif",
      });
      if (!engine) return;
      const e = engine;
      el.dataset.ready = "";

      const slot = hero.querySelector<HTMLElement>("[data-sphere-slot]");
      const layout = () => {
        const box = el.getBoundingClientRect();
        e.resize(box.width, box.height);
        if (slot) {
          const s = slot.getBoundingClientRect();
          e.place(s.left - box.left + s.width / 2, s.top - box.top + s.height / 2, Math.min(s.width, s.height));
        }
      };
      const ro = new ResizeObserver(layout);
      ro.observe(el);
      if (slot) ro.observe(slot);
      layout();
      cleanups.push(() => ro.disconnect());

      const colors = () => {
        const cs = getComputedStyle(hero);
        e.colors({
          accent: cs.getPropertyValue("--gb-pine").trim() || "#8ea3ff",
          ink: cs.getPropertyValue("--gb-pine-ink").trim() || "#0b101c",
        });
      };
      colors();
      const mo = new MutationObserver(() => requestAnimationFrame(colors));
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-design", "data-theme", "style"] });
      cleanups.push(() => mo.disconnect());

      const local = (ev: PointerEvent) => {
        const box = el.getBoundingClientRect();
        return [ev.clientX - box.left, ev.clientY - box.top] as const;
      };
      const move = (ev: PointerEvent) => {
        if (ev.pointerType === "touch") return;
        const [x, y] = local(ev);
        hero.style.cursor = e.pointer(x, y) && !(ev.target as HTMLElement).closest("a,button") ? "pointer" : "";
      };
      const leave = () => {
        e.pointer(null);
        hero.style.cursor = "";
      };
      const down = (ev: PointerEvent) => {
        if ((ev.target as HTMLElement).closest("a,button,input,select,label")) return;
        const [x, y] = local(ev);
        e.press(x, y);
      };
      hero.addEventListener("pointermove", move);
      hero.addEventListener("pointerleave", leave);
      hero.addEventListener("pointerdown", down);
      cleanups.push(() => {
        hero.removeEventListener("pointermove", move);
        hero.removeEventListener("pointerleave", leave);
        hero.removeEventListener("pointerdown", down);
      });

      // Scrolling away scatters the keys and fades the scene.
      const onScroll = () => {
        const r = hero.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
        e.scroll(p);
        el.style.opacity = String(1 - Math.min(1, Math.max(0, (p - 0.55) / 0.4)));
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
      cleanups.push(() => window.removeEventListener("scroll", onScroll));

      // Draw only while the hero is on screen and the tab is visible.
      let visible = true;
      const update = () => e.running(visible && !document.hidden);
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        update();
      });
      io.observe(hero);
      document.addEventListener("visibilitychange", update);
      cleanups.push(() => {
        io.disconnect();
        document.removeEventListener("visibilitychange", update);
      });
      update();
    };

    // Let the words paint first; the sphere follows a moment later.
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1));
    const handle = idle(() => void start(), { timeout: 600 });

    return () => {
      cancelled = true;
      (window.cancelIdleCallback ?? window.clearTimeout)(handle as number);
      cleanups.forEach((c) => c());
      engine?.dispose();
    };
  }, []);

  return <div ref={host} aria-hidden="true" className="fp-scene pointer-events-none absolute inset-0 z-[5]" />;
}
