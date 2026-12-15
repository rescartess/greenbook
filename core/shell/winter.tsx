"use client";

import { useEffect, useRef } from "react";
import { useDesign } from "@/core/design/theme";
import { AURORA_FRAGMENT, AURORA_VERTEX } from "./winter-aurora";
import { drawTeam, TEAM } from "./winter-santa";
import { GlassLens } from "./glass-lens";
import { paintStars } from "./stars";

/**
 * Winter, built again from nothing (owner request 16 Dec 2026: "completely rebuild the winter mode ... just
 * like the midnight we have but instead of the earth and stars we will have that sky and mountains and
 * northern lights moving slowly in the background"). The scene behind every Winter page, back to front: the
 * night sky, stars, the northern lights (winter-aurora.ts), now and then Santa's sleigh far away
 * (winter-santa.ts), a wide snow plain with a low range on the horizon, and the light the northern lights
 * throw on the snow. Second pass the same night (owner: "mountains are too close and the sky looks very close
 * and small, i want to give the illusion of vast sky"): the horizon is low, everything on it is tiny, and
 * the lights are seen in a wider view. The land is our own picture, made by scripts/winter-art/plain.c.
 *
 * Night only, like Midnight. Mounted by Shell and the login page; draws nothing in the other designs. Less
 * motion: one still picture of the sky, no Santa.
 */
export function WinterScene() {
  const { design } = useDesign();
  if (design !== "winter") return null;
  return <Night />;
}

const lessMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Night() {
  const stars = useRef<HTMLCanvasElement>(null);
  const aurora = useRef<HTMLCanvasElement>(null);
  const santa = useRef<HTMLCanvasElement>(null);

  // Night only: keep the page dark while Winter is on (the switch is hidden in this design).
  useEffect(() => {
    const root = document.documentElement;
    const keepDark = () => {
      if (root.getAttribute("data-design") === "winter" && root.getAttribute("data-theme") !== "dark") root.setAttribute("data-theme", "dark");
    };
    keepDark();
    const mo = new MutationObserver(keepDark);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-design"] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => (stars.current ? paintStars(stars.current, { reach: 0.79, band: (x, y) => Math.exp(-(((y - (0.75 - x * 0.62)) / 0.24) ** 2)) }) : undefined), []);
  useEffect(() => (aurora.current ? runAurora(aurora.current) : undefined), []);
  useEffect(() => (santa.current && !lessMotion() ? runSanta(santa.current) : undefined), []);

  return (
    <>
      <div aria-hidden="true" className="wn-scene pointer-events-none fixed inset-0 overflow-hidden">
        <canvas ref={stars} className="absolute inset-0 h-full w-full" />
        {TWINKLES.map(([x, y, s, d], k) => (
          <span key={k} className="wn-twinkle" style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, animationDuration: `${d}s`, animationDelay: `${-k * 1.7}s` }} />
        ))}
        <canvas ref={aurora} className="wn-aurora absolute inset-0 h-full w-full" />
        <canvas ref={santa} className="wn-santa absolute left-0 top-0 opacity-0" />
        {/* eslint-disable-next-line @next/next/no-img-element -- a fixed scenery picture in two sizes */}
        <img className="wn-range" alt="" src="/winter/snowfield-2k.webp" srcSet="/winter/snowfield-2k.webp 1920w, /winter/snowfield-4k.webp 3840w" sizes="max(100vw, 1180px)" width={3840} height={740} />
        {/* eslint-disable-next-line @next/next/no-img-element -- laid exactly over the land */}
        <img className="wn-range wn-range-light" alt="" src="/winter/snowfield-light.webp" width={3840} height={740} />
      </div>
      <GlassLens />
    </>
  );
}

/** A few stars that slowly brighten and fade: left %, top %, size, seconds. */
const TWINKLES: [number, number, number, number][] = [
  [8, 9, 2, 5.2], [19, 22, 1.5, 6.8], [27, 6, 2, 4.6], [36, 17, 1.5, 7.4], [44, 8, 2.5, 5.8], [53, 25, 1.5, 6.2],
  [61, 12, 2, 7.1], [70, 5, 1.5, 4.9], [79, 19, 2, 6.5], [88, 10, 2.5, 5.5], [95, 27, 1.5, 7.8], [13, 38, 1.5, 6.9], [66, 44, 1.5, 5.1], [91, 51, 2, 6.4],
];

/* ---------- Northern lights ---------- */

/** Drawn a little smaller than the screen (they are soft) at 24 pictures a second; steps down once or twice on slow computers. */
function runAurora(cv: HTMLCanvasElement) {
  const gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return;
  const still = lessMotion();
  const U: Record<string, WebGLUniformLocation | null> = {};
  try {
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, sh(gl.VERTEX_SHADER, AURORA_VERTEX));
    gl.attachShader(program, sh(gl.FRAGMENT_SHADER, AURORA_FRAGMENT));
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const k of ["res", "t"]) U[k] = gl.getUniformLocation(program, k);
  } catch {
    return; // the plain sky stays
  }

  let quality = window.innerWidth >= 900 ? 0.62 : 0.75;
  let fps = 24;
  const draw = () => {
    gl.uniform2f(U.res, cv.width, cv.height);
    // follows the clock, so the lights carry on where they were when the page changes
    gl.uniform1f(U.t, ((Date.now() / 1000) % 5400) * 0.72);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const fit = () => {
    cv.width = Math.max(1, Math.round(cv.clientWidth * quality));
    cv.height = Math.max(1, Math.round(cv.clientHeight * quality));
    gl.viewport(0, 0, cv.width, cv.height);
    draw();
  };
  let raf = 0;
  let last = 0;
  let before = 0;
  let slow = 0;
  let seen = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (document.hidden) {
      before = 0;
      return;
    }
    // Watch how smoothly the page runs; after a slow second and a half, draw less.
    if (before) {
      seen++;
      if (now - before > 42 && now - before < 400) slow++;
      if (seen >= 90) {
        if (slow > 45 && quality > 0.3) {
          quality *= 0.68;
          fps = 16;
          document.documentElement.setAttribute("data-glass-plain", "");
          fit();
        }
        seen = 0;
        slow = 0;
      }
    }
    before = now;
    if (now - last < 1000 / fps - 4) return;
    last = now;
    draw();
  };
  const ro = new ResizeObserver(fit);
  ro.observe(cv);
  fit();
  cv.classList.add("on");
  if (!still) raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    // The context is left alone: React may start this effect again on the same canvas.
  };
}

/* ---------- Santa, far away ---------- */

/**
 * One flight: when it began, how long it takes, how wide the team is on the screen (small = far), and the
 * line it follows (heights as parts of the window's height; `bow` bends the line up or down).
 */
type Flight = { start: number; seconds: number; width: number; from: number; to: number; bow: number };
/** Kept outside the component, so a flight goes on when the student opens another page. */
let flight: Flight | null = null;
let nextFlight = 0;
const between = (a: number, b: number) => a + Math.random() * (b - a);

function newFlight(now: number): Flight {
  const w = window.innerWidth;
  const far = Math.random(); // 0 nearer, 1 farther
  const width = (w < 640 ? 62 : 96) + (1 - far) * (w < 640 ? 26 : 52);
  const from = between(0.05, 0.6);
  return { start: now, width, from, to: Math.min(0.62, Math.max(0.04, from + between(-0.2, 0.2))), bow: between(-0.07, 0.09), seconds: Math.max(5, (w / 1440) * (6.2 + far * 2.2)) };
}

/** A small canvas carries the team across the sky, so only that little piece is redrawn. */
function runSanta(cv: HTMLCanvasElement) {
  const g = cv.getContext("2d");
  if (!g) return;
  let raf = 0;
  let timer = 0;
  const unitsWide = TEAM.left + TEAM.right;
  const unitsHigh = TEAM.up + TEAM.down;

  const fly = (now: number) => {
    if (!flight) return;
    const k = (now - flight.start) / (flight.seconds * 1000);
    if (k >= 1) {
      flight = null;
      nextFlight = now + between(24000, 52000);
      cv.style.opacity = "0";
      timer = window.setTimeout(check, 1000);
      return;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1) * 1.5; // drawn finer than the screen: he is tiny
    const size = flight.width / unitsWide;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pw = Math.ceil(flight.width * dpr);
    const ph = Math.ceil(unitsHigh * size * dpr);
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
      cv.style.width = `${pw / dpr}px`;
      cv.style.height = `${ph / dpr}px`;
    }
    const t = now / 1000;
    const { from, to, bow } = flight;
    const height = (u: number) => (from + (to - from) * u - Math.sin(u * Math.PI) * bow) * h;
    const x = -flight.width + k * (w + flight.width);
    const tilt = Math.atan2(height(k + 0.01) - height(k), 0.01 * (w + flight.width));
    cv.style.transform = `translate3d(${x}px, ${height(k) + Math.sin(t * 1.4) * 1.5}px, 0) rotate(${tilt}rad)`;
    cv.style.opacity = "1";

    const px = size * dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, pw, ph);
    g.setTransform(px, 0, 0, px, TEAM.left * px, TEAM.up * px);
    drawTeam(g, t);
    // so far away that only the dark shape is left, like in the owner's picture
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = "rgba(2,9,16,0.97)";
    g.fillRect(-TEAM.left, -TEAM.up, unitsWide, unitsHigh);
    g.globalCompositeOperation = "source-over";
    raf = requestAnimationFrame(fly);
  };

  const check = () => {
    window.clearTimeout(timer);
    const now = performance.now();
    if (!nextFlight) nextFlight = now + 5000; // the first one soon after the page opens
    if (!flight && now >= nextFlight && !document.hidden) flight = newFlight(now);
    if (flight) raf = requestAnimationFrame(fly);
    else timer = window.setTimeout(check, 1000);
  };
  check();
  return () => {
    window.clearTimeout(timer);
    cancelAnimationFrame(raf);
  };
}
