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
  /** Read out for the rail's dot ("Why us"). */
  label: string;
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

/** An element's own CSS `translate` in pixels (Tailwind's -translate-y-1/2 uses it; offsetTop ignores it). */
function ownShift(el: HTMLElement) {
  const t = getComputedStyle(el).translate;
  if (!t || t === "none") return { x: 0, y: 0 };
  const [a = "0px", b = "0px"] = t.split(" ");
  const px = (v: string, size: number) => (v.endsWith("%") ? (parseFloat(v) / 100) * size : parseFloat(v) || 0);
  return { x: px(a, el.offsetWidth), y: px(b, el.offsetHeight) };
}

/** Where an element sits inside its station, ignoring the station's own 3D movement. */
function offsetIn(el: HTMLElement, root: HTMLElement) {
  const shift = ownShift(el);
  let x = shift.x;
  let y = shift.y;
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
    const fill = st.querySelector<HTMLElement>("[data-rail-fill]");
    const dots = [...st.querySelectorAll<HTMLElement>("[data-rail-dot]")];
    const count = st.querySelector<HTMLElement>("[data-rail-count]");
    const cue = st.querySelector<HTMLElement>("[data-cue]");
    let engine: HeroEngine | null = null;
    let engineOn = false;
    let cancelled = false;
    const cleanups: (() => void)[] = [];

    // Where the journey starts on the page and how tall one station is (measured on resize, not per frame).
    let top = 0;
    let h = window.innerHeight;
    let vw = window.innerWidth;
    const measure = () => {
      h = st.clientHeight || window.innerHeight;
      vw = st.clientWidth || window.innerWidth;
      top = box.getBoundingClientRect().top + window.scrollY;
    };
    measure();

    // `target` follows the scroll bar; `cur` glides after it, so a mouse wheel's steps become one smooth flight.
    let target = 0;
    let cur = 0;
    const readTarget = () => {
      target = clamp((window.scrollY - top) / h, 0, end + 0.5);
    };
    readTarget();
    cur = target;

    // ---- the page's own 3D: each station's layers move through depth (styles written only when they change)
    const written = new WeakMap<HTMLElement, Record<string, string>>();
    const put = (el: HTMLElement, prop: string, value: string) => {
      let prev = written.get(el);
      if (!prev) written.set(el, (prev = {}));
      if (prev[prop] === value) return;
      prev[prop] = value;
      el.style.setProperty(prop, value);
    };
    const apply = (u: number) => {
      if (still.matches) {
        layers.forEach((l) => {
          l.removeAttribute("style");
          written.delete(l);
        });
        return;
      }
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
        put(l, "visibility", visible ? "visible" : "hidden");
        if (!visible) return;
        put(l, "transform", `translate3d(${tx.toFixed(1)}px,0,${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`);
        put(l, "opacity", opacity.toFixed(3));
        put(l, "pointer-events", enter > 0.92 && leave < 0.15 ? "auto" : "none");
      });
      rings.forEach((ring) => {
        const s = stations[Number(ring.dataset.ring)];
        const n = Number(ring.dataset.count) || 6;
        const p = smooth(0.08, 0.92, (u - s.at) / s.hold);
        put(ring, "--ring-turn", `${(-p * (n - 1) * (360 / n)).toFixed(2)}deg`);
      });
    };

    // The rail on the right: how far along you are, and which part you're in.
    const rail = (u: number) => {
      if (fill) put(fill, "transform", `scaleY(${clamp(u / end).toFixed(4)})`);
      let active = 0;
      stations.forEach((s, i) => {
        if (u >= s.at - 0.5) active = i;
      });
      dots.forEach((d, i) => put(d, "--on", i === active ? "1" : i < active ? "0.5" : "0"));
      if (count) {
        const label = String(active + 1).padStart(2, "0");
        if (count.textContent !== label) count.textContent = label;
      }
      if (cue) {
        put(cue, "opacity", (1 - smooth(0.01, 0.12, u)).toFixed(3));
        put(cue, "visibility", u > 0.13 ? "hidden" : "visible");
      }
    };

    // ---- one loop for everything: the glide, the layers, the rail and the 3D world
    let raf = 0;
    let lastT = 0;
    let shown = -1;
    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
      lastT = now;
      if (still.matches) cur = target;
      else {
        cur += (target - cur) * (1 - Math.exp(-dt * 6.5));
        if (Math.abs(target - cur) < 0.0004) cur = target;
      }
      if (cur !== shown) {
        shown = cur;
        apply(cur);
        rail(cur);
        engine?.travel(still.matches ? 0 : cur);
      }
      if (engine && engineOn) engine.render();
      if (cur !== target || (engine && engineOn)) raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (raf) return;
      lastT = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const onScroll = () => {
      readTarget();
      kick();
    };
    const onResize = () => {
      measure();
      readTarget();
      shown = -1;
      kick();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    still.addEventListener("change", onResize);
    cleanups.push(() => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      still.removeEventListener("change", onResize);
      if (raf) cancelAnimationFrame(raf);
    });
    apply(cur);
    rail(cur);

    // Each part is scaled down just enough to fit the screen (phones, short windows).
    const fits = [...st.querySelectorAll<HTMLElement>("[data-fit]")];
    const fit = () => {
      const fh = st.clientHeight;
      const fw = st.clientWidth;
      fits.forEach((f) => {
        if (still.matches) return f.style.removeProperty("--fit");
        const cs = getComputedStyle(f.parentElement!);
        const availH = fh - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        const availW = fw - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const scale = Math.min(1, availH / Math.max(1, f.scrollHeight), availW / Math.max(1, f.scrollWidth));
        f.style.setProperty("--fit", scale.toFixed(3));
      });
    };
    const fitRo = new ResizeObserver(() => {
      fit();
      onResize();
    });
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
      if (target >= s.at - 0.05 && target <= s.at + s.hold + 0.05) return;
      window.scrollTo({ top: top + (s.at + Math.min(0.2, s.hold / 2)) * h, behavior: "instant" as ScrollBehavior });
    };
    st.addEventListener("focusin", focusIn);
    cleanups.push(() => st.removeEventListener("focusin", focusIn));

    // #3d-check at the end of the address shows what the 3D world is doing (for testing on any browser).
    let status = "loading";
    let check: HTMLElement | null = null;
    if (window.location.hash === "#3d-check") {
      check = document.createElement("div");
      check.className = "fp-3d-check";
      st.appendChild(check);
      const show = () => {
        const s = engine?.stats();
        check!.textContent = `3D: ${status}${s ? ` · ${s.fps} fps · ${s.dpr}x` : ""} · WebGL2: ${typeof WebGL2RenderingContext === "undefined" ? "no" : "yes"}`;
      };
      show();
      const t = window.setInterval(show, 500);
      cleanups.push(() => {
        window.clearInterval(t);
        check?.remove();
      });
    }

    // ---- the 3D world (three.js), after the words paint
    const start = async (attempt = 0) => {
      try {
        const { createHeroEngine } = await import("./hero3d/engine");
        if (cancelled) return;
        engine = createHeroEngine(host, {
          reducedMotion: still.matches,
          small: window.innerWidth < 768,
          font: getComputedStyle(st).fontFamily || "system-ui, sans-serif",
        });
        if (!engine) {
          status = "no WebGL";
          return;
        }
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
          e.travel(cur);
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

        // Touch the sphere, press a key (only at the start, where the sphere is). The camera leans with the pointer.
        const local = (ev: PointerEvent) => {
          const b = host.getBoundingClientRect();
          return [ev.clientX - b.left, ev.clientY - b.top] as const;
        };
        const move = (ev: PointerEvent) => {
          if (ev.pointerType === "touch" || target > 0.3) return;
          const [x, y] = local(ev);
          st.style.cursor = e.pointer(x, y) && !(ev.target as HTMLElement).closest("a,button") ? "pointer" : "";
        };
        const leave = () => {
          e.pointer(null);
          st.style.cursor = "";
        };
        const down = (ev: PointerEvent) => {
          if (target > 0.3 || (ev.target as HTMLElement).closest("a,button,input,select,label")) return;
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

        // Every shader is ready before the first frame, so the flight never stalls on one.
        await e.warm();
        if (cancelled) return;
        status = "on";

        // Draw only while the journey is on screen and the tab is visible.
        let visible = true;
        const update = () => {
          engineOn = visible && !document.hidden;
          e.running(engineOn);
          if (engineOn) kick();
        };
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

        // If the browser takes the GPU away and doesn't give it back (Safari does this to parked pages),
        // start the 3D world again with a fresh canvas.
        const cv = host.querySelector("canvas");
        let lostTimer = 0;
        const lost = () => {
          status = "lost";
          lostTimer = window.setTimeout(restart, 1500);
        };
        const back = () => {
          status = "on";
          window.clearTimeout(lostTimer);
        };
        const restart = () => {
          if (cancelled) return;
          cleanupEngine();
          void start(attempt + 1);
        };
        cv?.addEventListener("webglcontextlost", lost);
        cv?.addEventListener("webglcontextrestored", back);
        const cleanupEngine = () => {
          window.clearTimeout(lostTimer);
          cv?.removeEventListener("webglcontextlost", lost);
          cv?.removeEventListener("webglcontextrestored", back);
          io.disconnect();
          document.removeEventListener("visibilitychange", update);
          engineOn = false;
          engine?.dispose();
          engine = null;
        };
        cleanups.push(() => {
          window.clearTimeout(lostTimer);
          cv?.removeEventListener("webglcontextlost", lost);
          cv?.removeEventListener("webglcontextrestored", back);
        });
      } catch (err) {
        status = `error: ${err instanceof Error ? err.message : String(err)}`;
        engine?.dispose();
        engine = null;
        engineOn = false;
        // one more try after a moment (a busy GPU at load time)
        if (attempt < 1 && !cancelled) window.setTimeout(() => void start(attempt + 1), 1200);
      }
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

        {/* How far along you are: a rail on the right with one dot per part (each jumps there). */}
        <nav aria-label="Parts of this page" className="fp-rail">
          <span className="fp-rail-count font-mono" aria-hidden="true">
            <span data-rail-count>01</span>
            <span className="opacity-50">/{String(stations.length).padStart(2, "0")}</span>
          </span>
          <span className="fp-rail-track">
            <span data-rail-fill className="fp-rail-fill" />
            {stations.map((s, i) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                data-rail-dot
                aria-label={s.label}
                className="fp-rail-dot"
                style={{ top: `${(s.at / end) * 100}%`, "--on": i === 0 ? 1 : 0 } as CSSProperties}
              />
            ))}
          </span>
        </nav>

        {/* At the start: say it plainly, this page moves when you scroll. */}
        <a href={`#${stations[1]?.id ?? "top"}`} data-cue className="fp-cue font-mono" aria-label="Scroll down">
          <span className="fp-cue-mouse" aria-hidden="true">
            <span />
          </span>
          Scroll
        </a>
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
