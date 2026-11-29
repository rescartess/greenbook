"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { HeroEngine } from "./hero3d/engine";

/**
 * The home page as one 3D journey (owner request 29 Nov 2026: "you literally move inside, outside or
 * sideways as if you are moving in a 3D place ... you don't just scroll down"). The screen stays put while
 * the page scrolls; scrolling flies a camera through the 3D world (./hero3d/engine) and each part of the
 * page comes out of the depth from one side, holds, then flies past you. The 3D world loads after the words
 * paint and draws only while the journey is on screen. People who ask for less motion get the plain page.
 *
 * Positions are in "stations": one station is one screen height of scrolling.
 */

export type Station = {
  id: string;
  /** Where its still moment starts and how long it lasts, in stations. */
  at: number;
  hold: number;
  /** -1 comes in from the left, 1 from the right, 0 from straight ahead. */
  side: -1 | 0 | 1;
  /** Behind the 3D world (the big name under the sphere). */
  back?: ReactNode;
  children: ReactNode;
  /** Turns a ring of tiles (FeatureRing) while it holds. */
  ring?: number;
  className?: string;
};

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const easeIn = (x: number) => Math.pow(clamp(x), 2.2);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Where an element sits inside its station, ignoring the station's own 3D movement. */
function offsetIn(el: HTMLElement, root: HTMLElement) {
  let x = 0;
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

export function Journey({ stations, end }: { stations: Station[]; end: number }) {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = root.current;
    const st = stage.current;
    const host = canvas.current;
    if (!box || !st || !host) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const layers = [...st.querySelectorAll<HTMLElement>("[data-station]")];
    const rings = [...st.querySelectorAll<HTMLElement>("[data-ring]")];
    let engine: HeroEngine | null = null;
    let cancelled = false;
    let u = 0;
    const cleanups: (() => void)[] = [];

    // ---- the page's own 3D: each station's layers move through depth
    const apply = () => {
      const h = st.clientHeight || window.innerHeight;
      const r = box.getBoundingClientRect();
      u = clamp(-r.top / h, 0, end + 0.5);
      if (still.matches) {
        layers.forEach((l) => l.removeAttribute("style"));
        engine?.travel(0);
        return;
      }
      const vw = st.clientWidth;
      layers.forEach((l) => {
        const s = stations[Number(l.dataset.station)];
        // comes in over the half screen before its moment, leaves over the next half screen
        const enter = s.at === 0 ? 1 : clamp((u - (s.at - 0.5)) / 0.5);
        const leave = s.at + s.hold >= end ? 0 : clamp((u - (s.at + s.hold)) / 0.45);
        const visible = enter > 0 && leave < 1;
        const e = easeOut(enter);
        const x = easeIn(leave);
        const z = -1500 * (1 - e) + 900 * x;
        const tx = s.side * (0.34 * vw * (1 - e) - 0.12 * vw * x);
        const ry = -s.side * 34 * (1 - e) + s.side * 14 * x;
        const rx = 8 * (1 - e) - 6 * x;
        const opacity = enter < 1 ? smooth(0.15, 0.7, enter) : 1 - smooth(0.05, 0.6, leave);
        l.style.transform = `translate3d(${tx.toFixed(1)}px,0,${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
        l.style.opacity = opacity.toFixed(3);
        l.style.visibility = visible ? "visible" : "hidden";
        l.style.pointerEvents = enter > 0.92 && leave < 0.15 ? "auto" : "none";
        // things far away go a little soft
        l.style.filter = z < -500 ? `blur(${Math.min(6, (-z - 500) / 160).toFixed(1)}px)` : z > 250 ? `blur(${Math.min(8, (z - 250) / 90).toFixed(1)}px)` : "";
      });
      rings.forEach((ring) => {
        const s = stations[Number(ring.dataset.ring)];
        const n = Number(ring.dataset.count) || 6;
        const p = smooth(0.08, 0.92, (u - s.at) / s.hold);
        ring.style.setProperty("--ring-turn", `${(-p * (n - 1) * (360 / n)).toFixed(2)}deg`);
      });
      engine?.travel(u);
    };

    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        apply();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    still.addEventListener("change", onScroll);
    cleanups.push(() => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      still.removeEventListener("change", onScroll);
    });
    apply();

    // Each part is scaled down just enough to fit the screen (phones, short windows).
    const fits = [...st.querySelectorAll<HTMLElement>("[data-fit]")];
    const fit = () => {
      const h = st.clientHeight;
      const w = st.clientWidth;
      fits.forEach((f) => {
        if (still.matches) return f.style.removeProperty("--fit");
        const cs = getComputedStyle(f.parentElement!);
        const availH = h - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        const availW = w - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const scale = Math.min(1, availH / Math.max(1, f.scrollHeight), availW / Math.max(1, f.scrollWidth));
        f.style.setProperty("--fit", scale.toFixed(3));
      });
    };
    const fitRo = new ResizeObserver(fit);
    fitRo.observe(st);
    fits.forEach((f) => fitRo.observe(f));
    fit();
    cleanups.push(() => fitRo.disconnect());

    // Tabbing to a link in a part that isn't on screen scrolls the journey there.
    const focusIn = (e: FocusEvent) => {
      if (still.matches) return;
      const l = (e.target as HTMLElement).closest<HTMLElement>("[data-station]");
      if (!l) return;
      const s = stations[Number(l.dataset.station)];
      if (u >= s.at - 0.05 && u <= s.at + s.hold + 0.05) return;
      const h = st.clientHeight || window.innerHeight;
      window.scrollTo({ top: box.offsetTop + (s.at + Math.min(0.2, s.hold / 2)) * h, behavior: "instant" as ScrollBehavior });
    };
    st.addEventListener("focusin", focusIn);
    cleanups.push(() => st.removeEventListener("focusin", focusIn));

    // ---- the 3D world (three.js), after the words paint
    const start = async () => {
      const { createHeroEngine } = await import("./hero3d/engine");
      if (cancelled) return;
      engine = createHeroEngine(host, {
        reducedMotion: still.matches,
        small: window.innerWidth < 768,
        font: getComputedStyle(st).fontFamily || "system-ui, sans-serif",
      });
      if (!engine) return;
      const e = engine;
      host.dataset.ready = "";

      const slot = st.querySelector<HTMLElement>("[data-sphere-slot]");
      const hero = slot?.closest<HTMLElement>("[data-station]");
      const layout = () => {
        e.resize(host.clientWidth, host.clientHeight);
        if (slot && hero) {
          const o = offsetIn(slot, hero);
          e.place(o.x + slot.offsetWidth / 2, o.y + slot.offsetHeight / 2, Math.min(slot.offsetWidth, slot.offsetHeight));
        }
        e.travel(u);
      };
      const ro = new ResizeObserver(layout);
      ro.observe(host);
      if (slot) ro.observe(slot);
      layout();
      cleanups.push(() => ro.disconnect());

      const colors = () => {
        const cs = getComputedStyle(st);
        e.colors({
          accent: cs.getPropertyValue("--gb-pine").trim() || "#8ea3ff",
          ink: cs.getPropertyValue("--gb-pine-ink").trim() || "#0b101c",
          bg: cs.getPropertyValue("--gb-canvas").trim() || "#0b101c",
        });
      };
      colors();
      const mo = new MutationObserver(() => requestAnimationFrame(colors));
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-design", "data-theme", "style"] });
      cleanups.push(() => mo.disconnect());

      // Touch the sphere, press a key (only at the start, where the sphere is).
      const local = (ev: PointerEvent) => {
        const b = host.getBoundingClientRect();
        return [ev.clientX - b.left, ev.clientY - b.top] as const;
      };
      const move = (ev: PointerEvent) => {
        if (ev.pointerType === "touch" || u > 0.3) return;
        const [x, y] = local(ev);
        st.style.cursor = e.pointer(x, y) && !(ev.target as HTMLElement).closest("a,button") ? "pointer" : "";
      };
      const leave = () => {
        e.pointer(null);
        st.style.cursor = "";
      };
      const down = (ev: PointerEvent) => {
        if (u > 0.3 || (ev.target as HTMLElement).closest("a,button,input,select,label")) return;
        const [x, y] = local(ev);
        e.press(x, y);
      };
      st.addEventListener("pointermove", move);
      st.addEventListener("pointerleave", leave);
      st.addEventListener("pointerdown", down);
      cleanups.push(() => {
        st.removeEventListener("pointermove", move);
        st.removeEventListener("pointerleave", leave);
        st.removeEventListener("pointerdown", down);
      });

      // Draw only while the journey is on screen and the tab is visible.
      let visible = true;
      const update = () => e.running(visible && !document.hidden);
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        update();
      });
      io.observe(st);
      document.addEventListener("visibilitychange", update);
      cleanups.push(() => {
        io.disconnect();
        document.removeEventListener("visibilitychange", update);
      });
      update();
    };
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1));
    const handle = idle(() => void start(), { timeout: 600 });

    return () => {
      cancelled = true;
      (window.cancelIdleCallback ?? window.clearTimeout)(handle as number);
      cleanups.forEach((c) => c());
      engine?.dispose();
    };
  }, [stations, end]);

  return (
    <div ref={root} className="fp-journey relative" style={{ "--journey-end": end } as CSSProperties}>
      {/* Places the menu links jump to: the still moment of each part. */}
      {stations.map((s) => (
        <span key={s.id} id={s.id} aria-hidden="true" className="fp-journey-mark" style={{ "--at": s.at + Math.min(0.2, s.hold / 2) } as CSSProperties} />
      ))}
      <div ref={stage} className="fp-stage fp-dark">
        {stations.map((s, i) =>
          s.back ? (
            <div key={`${s.id}-back`} data-station={i} className="fp-station fp-station-back" data-first={i === 0 ? "" : undefined}>
              {s.back}
            </div>
          ) : null,
        )}
        <div ref={canvas} aria-hidden="true" className="fp-scene" />
        {stations.map((s, i) => (
          <section key={s.id} data-station={i} className={`fp-station ${s.className ?? ""}`} data-first={i === 0 ? "" : undefined}>
            <div data-fit className="fp-fit">
              {s.children}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/**
 * Six tiles on a ring that turns as the page scrolls (the "Why us?" part). `index` is the station's
 * place in the journey, so the ring knows when to turn.
 */
export function FeatureRing({ tiles, index }: { tiles: ReactNode[]; index: number }) {
  return (
    <div className="fp-ring-view">
      <div className="fp-ring" data-ring={index} data-count={tiles.length} style={{ "--n": tiles.length } as CSSProperties}>
        {tiles.map((t, i) => (
          <div key={i} className="fp-ring-item" style={{ "--i": i } as CSSProperties}>
            {t}
          </div>
        ))}
      </div>
    </div>
  );
}
