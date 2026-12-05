"use client";

import { useEffect, useRef } from "react";
import { dayFlake, FLAKE_R, nightFlake } from "./snowflake-shape";
import { blowAway, COLUMN, deposit, dust, heightAt, makePile, makeShakeDetector, resize, settle, sweep, total, type Pile } from "./snow-physics";

/**
 * Winter design snow you can touch (owner request 30 Nov 2026): flakes drift away from the pointer or
 * a finger, land and pile up along the bottom, and the pile can be pushed left or right with the
 * pointer. Snow pushed off either edge is gone; a quick back-and-forth shake over the pile blows it
 * all away.
 *
 * Safe for the page underneath: the canvas never takes clicks or taps (`pointer-events: none`), the
 * listeners only watch (passive, never cancel anything), and the pile stops at the side menu on
 * laptops and sits on top of the tab bar on phones, so it never lies over a menu button.
 * It runs only in the Winter design, only while the page is visible, and not at all for people who
 * ask for less motion.
 *
 * The flakes are real crystals since 5 Dec 2026 (owner: "the snowflakes are just circles now, make them
 * like the one in the photo"): the day crystal by light, the twelve-armed night crystal in dark mode
 * (snowflake-shape.ts), each turning slowly, plus a few big out-of-focus ones close to the eye and
 * tiny specks far away, like the owner's photo. Each kind is drawn once into a small picture
 * (`sprites`) and then only stamped, so a frame costs about the same as the old dots.
 */

type Kind = "crystal" | "speck" | "bokeh";
type Flake = {
  kind: Kind;
  x: number;
  y: number;
  /** Drawn radius. */
  r: number;
  /** Radius used for landing and for the pile (the old dot sizes). */
  hit: number;
  fall: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  sway: number;
  alpha: number;
  angle: number;
  spin: number;
  /** The slow turn the flake goes back to after a touch. */
  base: number;
};

type Sprites = { crystal: HTMLCanvasElement; bokeh: HTMLCanvasElement; speck: HTMLCanvasElement };
const SPRITE = 96;

/** Draw the current mode's crystal (and its blurred twin, and a speck) once. */
function makeSprites(night: boolean, color: string, edge: string, glow: string): Sprites | null {
  const make = (size: number) => {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    return c;
  };
  const crystal = make(SPRITE);
  const g = crystal.getContext("2d");
  if (!g) return null;
  g.translate(SPRITE / 2, SPRITE / 2);
  const k = (SPRITE / 2 - 4) / FLAKE_R;
  g.scale(k, k);
  g.lineCap = "round";
  g.lineJoin = "round";
  if (night) {
    const f = nightFlake();
    g.shadowColor = glow;
    g.shadowBlur = 10;
    g.fillStyle = edge;
    g.globalAlpha = 0.34;
    g.fill(new Path2D(f.plates));
    g.globalAlpha = 1;
    g.strokeStyle = color;
    g.lineWidth = 1.7;
    g.stroke(new Path2D(f.plates));
    g.lineWidth = 1.1;
    g.globalAlpha = 0.85;
    g.stroke(new Path2D(f.ridges));
    g.globalAlpha = 1;
    g.lineWidth = 1.5;
    g.stroke(new Path2D(f.core));
  } else {
    const f = dayFlake();
    const arms = new Path2D(f.arms);
    g.strokeStyle = edge;
    g.lineWidth = 7;
    g.globalAlpha = 0.55;
    g.stroke(arms);
    g.globalAlpha = 1;
    g.shadowColor = glow;
    g.shadowBlur = 8;
    g.strokeStyle = color;
    g.lineWidth = 3.2;
    g.stroke(arms);
    g.fillStyle = color;
    g.fill(new Path2D(f.tips));
    g.lineWidth = 2.4;
    g.stroke(new Path2D(f.core));
  }
  // Out of focus: the crystal shrunk and blown up again is soft, in every browser.
  const tiny = make(18);
  tiny.getContext("2d")?.drawImage(crystal, 0, 0, 18, 18);
  const bokeh = make(SPRITE);
  const b = bokeh.getContext("2d");
  if (b) {
    b.imageSmoothingEnabled = true;
    b.imageSmoothingQuality = "high";
    b.drawImage(tiny, 0, 0, SPRITE, SPRITE);
    b.globalCompositeOperation = "destination-over";
    const halo = b.createRadialGradient(SPRITE / 2, SPRITE / 2, 0, SPRITE / 2, SPRITE / 2, SPRITE / 2);
    halo.addColorStop(0, glow);
    halo.addColorStop(1, "rgba(255,255,255,0)");
    b.globalAlpha = 0.35;
    b.fillStyle = halo;
    b.fillRect(0, 0, SPRITE, SPRITE);
  }
  const speck = make(16);
  const s = speck.getContext("2d");
  if (s) {
    const dot = s.createRadialGradient(8, 8, 0, 8, 8, 8);
    dot.addColorStop(0, color);
    dot.addColorStop(0.45, color);
    dot.addColorStop(1, "rgba(255,255,255,0)");
    s.fillStyle = dot;
    s.fillRect(0, 0, 16, 16);
  }
  return { crystal, bokeh, speck };
}

/** The pile, kept while the student moves between pages. */
let saved: { pile: Pile; width: number } | null = null;

const REACH = 150; // how far the pointer pushes flakes, in pixels (110 until 5 Dec 2026)

export function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const root = document.documentElement;
    const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let raf = 0;
    let running = false;
    let last = 0;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let floor = 0;
    let wall = 0;
    let maxH = 20;
    let pile: Pile = makePile(1, 1);
    const flakes: Flake[] = [];
    let snow = "#ffffff";
    let edge = "rgba(40, 80, 130, 0.28)";
    let sprites: Sprites | null = null;
    let spriteKey = "";
    const darkScheme = window.matchMedia("(prefers-color-scheme: dark)");
    let clearing = 0;
    const pointer = { x: -1e4, y: -1e4, vx: 0, vy: 0, t: -1e4 };
    const shaken = makeShakeDetector();

    /** Which kind the i-th flake is: about half crystals, a third specks, the rest out of focus. */
    const kindOf = (i: number): Kind => (i % 6 === 5 ? "bokeh" : i % 3 === 1 ? "speck" : "crystal");

    const spawn = (anywhere: boolean, kind: Kind): Flake => {
      const hit = 1.4 + Math.random() * 2.6;
      const big = W < 640 ? 0.75 : 1;
      const r = (kind === "crystal" ? 7 + Math.random() * 10 : kind === "bokeh" ? 20 + Math.random() * 16 : 1.6 + Math.random() * 1.6) * big;
      return {
        kind,
        x: Math.random() * W,
        y: anywhere ? Math.random() * floor : -r * 2 - Math.random() * 60,
        r,
        hit,
        fall: kind === "bokeh" ? 46 + Math.random() * 30 : kind === "speck" ? 18 + Math.random() * 18 : 22 + Math.random() * 26 + r * 1.4,
        vx: 0,
        vy: 0,
        phase: Math.random() * Math.PI * 2,
        speed: (Math.PI * 2) / (3 + Math.random() * 4),
        sway: 6 + Math.random() * 10,
        alpha: kind === "bokeh" ? 0.16 + Math.random() * 0.16 : kind === "speck" ? 0.45 + Math.random() * 0.4 : 0.7 + Math.random() * 0.3,
        angle: Math.random() * Math.PI,
        spin: 0,
        base: (Math.random() - 0.5) * (kind === "bokeh" ? 0.3 : 0.9),
      };
    };

    const readColors = () => {
      const cs = getComputedStyle(canvas);
      snow = cs.getPropertyValue("--wm-snow").trim() || "#ffffff";
      edge = cs.getPropertyValue("--wm-snow-edge").trim() || "rgba(40, 80, 130, 0.28)";
      const night = cs.getPropertyValue("--wm-flake-kind").trim() === "night";
      const color = cs.getPropertyValue(night ? "--wm-night-flake" : "--wm-flake").trim() || "#ffffff";
      const under = cs.getPropertyValue(night ? "--wm-night-plate" : "--wm-flake-edge").trim() || "#a9bde6";
      const glow = cs.getPropertyValue(night ? "--wm-night-glow" : "--wm-flake-glow").trim() || "#dfe8ff";
      const key = [night, color, under, glow].join("|");
      if (key !== spriteKey || !sprites) {
        sprites = makeSprites(night, color, under, glow);
        spriteKey = key;
      }
    };

    /** Where the floor and the side menu are, how big the canvas is. */
    const measure = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const bar = document.querySelector<HTMLElement>("[data-snow-floor]")?.getBoundingClientRect();
      floor = bar && bar.width > 0 && bar.height > 0 ? bar.top : H;
      const side = document.querySelector<HTMLElement>("[data-snow-wall]")?.getBoundingClientRect();
      wall = side && side.width > 0 && side.height > 0 ? side.right : 0;
      maxH = W < 640 ? 14 : 22;
      const width = Math.max(1, W - wall);
      if (!saved) {
        const fresh = makePile(width, maxH);
        dust(fresh, W < 640 ? 2.5 : 3.5);
        saved = { pile: fresh, width };
      } else if (saved.width !== width || saved.pile.max !== maxH) {
        saved = { pile: resize(saved.pile, width, maxH), width };
      }
      pile = saved.pile;
      const count = W < 640 ? 16 : 30;
      while (flakes.length < count) flakes.push(spawn(true, kindOf(flakes.length)));
      flakes.length = count;
      readColors();
    };

    const frame = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const pushing = now - pointer.t < 260;
      const damp = Math.exp(-1.8 * dt);

      for (const f of flakes) {
        if (pushing) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < REACH * REACH) {
            const d = Math.sqrt(d2) || 1;
            const k = (1 - d / REACH) ** 2;
            f.vx += ((dx / d) * 1800 * k + pointer.vx * 0.8 * k) * dt;
            f.vy += ((dy / d) * 1800 * k + pointer.vy * 0.8 * k) * dt;
            // a touched crystal spins, the way it turns over in a puff of air
            f.spin += (dx * pointer.vy - dy * pointer.vx > 0 ? 1 : -1) * 14 * k * dt;
          }
        }
        f.vx = Math.max(-700, Math.min(700, f.vx * damp));
        f.vy = Math.max(-500, Math.min(500, f.vy * damp));
        f.phase += f.speed * dt;
        f.spin = f.base + (f.spin - f.base) * Math.exp(-1.2 * dt);
        f.angle += f.spin * dt;
        f.x += (f.vx + Math.cos(f.phase) * f.sway * f.speed) * dt;
        f.y += (f.fall + f.vy) * dt;
        const edgeX = f.r + 12;
        if (f.x < -edgeX) f.x += W + edgeX * 2;
        else if (f.x > W + edgeX) f.x -= W + edgeX * 2;
        if (f.y < -60) f.y = -60;
        if (f.kind === "bokeh") {
          // close to the eye: passes in front of the pile and leaves at the bottom
          if (f.y - f.r > H) Object.assign(f, spawn(false, f.kind));
          continue;
        }
        const onPile = f.x >= wall;
        const ground = floor - (onPile ? heightAt(pile, f.x - wall) : 0);
        if (f.y + f.hit >= ground) {
          if (onPile && clearing === 0) deposit(pile, f.x - wall, Math.PI * f.hit * f.hit * 2.5);
          Object.assign(f, spawn(false, f.kind));
        }
      }

      if (clearing > 0) {
        blowAway(pile);
        clearing -= 1;
      }
      settle(pile);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (sprites) {
        for (const f of flakes) {
          const img = sprites[f.kind];
          const c = Math.cos(f.angle) * dpr;
          const s = Math.sin(f.angle) * dpr;
          ctx.setTransform(c, s, -s, c, f.x * dpr, f.y * dpr);
          ctx.globalAlpha = f.alpha;
          ctx.drawImage(img, -f.r, -f.r, f.r * 2, f.r * 2);
        }
      }
      ctx.globalAlpha = 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = snow;
      ctx.strokeStyle = edge;
      if (total(pile) > 0.5) {
        const h = pile.heights;
        ctx.beginPath();
        ctx.moveTo(wall, floor + 1);
        for (let i = 0; i < h.length; i++) ctx.lineTo(wall + i * COLUMN, floor - h[i]);
        ctx.lineTo(W, floor - h[h.length - 1]);
        ctx.lineTo(W, floor + 1);
        ctx.closePath();
        ctx.globalAlpha = 0.97;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        for (let i = 0; i < h.length; i++) {
          const x = wall + i * COLUMN;
          if (i === 0) ctx.moveTo(x, floor - h[i]);
          else ctx.lineTo(x, floor - h[i]);
        }
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      raf = requestAnimationFrame(frame);
    };

    const active = () => root.getAttribute("data-design") === "winter" && !lessMotion.matches && document.visibilityState === "visible";
    const sync = () => {
      if (active() && !running) {
        measure();
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      } else if (!active() && running) {
        running = false;
        cancelAnimationFrame(raf);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    /** The pointer or a finger moved. Only watches: never stops a click, a tap or a scroll. */
    const moved = (x: number, y: number) => {
      const now = performance.now();
      const gap = now - pointer.t;
      const dx = gap < 120 ? x - pointer.x : 0;
      const dy = gap < 120 ? y - pointer.y : 0;
      if (gap < 120 && gap > 0) {
        pointer.vx = pointer.vx * 0.5 + ((dx / gap) * 1000) * 0.5;
        pointer.vy = pointer.vy * 0.5 + ((dy / gap) * 1000) * 0.5;
      } else {
        pointer.vx = 0;
        pointer.vy = 0;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.t = now;
      if (!running || dx === 0) return;
      const nearPile = x >= wall && y >= floor - maxH - 36 && y <= floor + 10;
      if (!nearPile) return;
      sweep(pile, x - wall, dx);
      if (shaken(dx, now) && total(pile) > 1) clearing = 50;
    };
    const onPointer = (e: PointerEvent) => moved(e.clientX, e.clientY);
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) moved(t.clientX, t.clientY);
    };

    let measuring = 0;
    const onResize = () => {
      cancelAnimationFrame(measuring);
      measuring = requestAnimationFrame(() => running && measure());
    };
    const observer = new MutationObserver(() => {
      sync();
      if (running) requestAnimationFrame(readColors);
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-design", "data-theme"] });
    const opts: AddEventListenerOptions = { passive: true };
    window.addEventListener("pointermove", onPointer, opts);
    window.addEventListener("pointerdown", onPointer, opts);
    window.addEventListener("touchstart", onTouch, opts);
    window.addEventListener("touchmove", onTouch, opts);
    window.addEventListener("resize", onResize, opts);
    document.addEventListener("visibilitychange", sync);
    lessMotion.addEventListener("change", sync);
    const onScheme = () => running && requestAnimationFrame(readColors);
    darkScheme.addEventListener("change", onScheme);
    // The side menu and tab bar may arrive a little later (they load separately); measure again then.
    const remeasure = window.setTimeout(() => running && measure(), 800);
    sync();

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(measuring);
      window.clearTimeout(remeasure);
      observer.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", sync);
      lessMotion.removeEventListener("change", sync);
      darkScheme.removeEventListener("change", onScheme);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="wm-only wm-snowfall pointer-events-none fixed inset-0 h-full w-full" />;
}
