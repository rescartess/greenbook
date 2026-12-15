"use client";

import { useEffect, useRef } from "react";
import { useDesign } from "@/core/design/theme";
import { AURORA_FRAGMENT, AURORA_VERTEX } from "./winter-aurora";
import { drawLights, drawTeam, TEAM } from "./winter-santa";
import { GlassLens } from "./winter-glass";

/**
 * Winter, built again from nothing (owner request 16 Dec 2026: "completely rebuild the winter mode ... just
 * like the midnight we have but instead of the earth and stars we will have that sky and mountains and
 * northern lights moving slowly in the background"). The scene behind every Winter page, back to front: the
 * night sky, stars, the northern lights (winter-aurora.ts), now and then Santa's sleigh (winter-santa.ts), a
 * snowy mountain range with pines, and the light the northern lights throw on its snow. The mountains are our
 * own picture, made by code outside the repo (terrain worn down by water and ice, then lit by the moon).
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

  useEffect(() => (stars.current ? paintStars(stars.current) : undefined), []);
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
        <canvas ref={santa} className="absolute inset-x-0 top-0 w-full" />
        {/* eslint-disable-next-line @next/next/no-img-element -- a fixed scenery picture in two sizes */}
        <img className="wn-range" alt="" src="/winter/mountains-2k.webp" srcSet="/winter/mountains-2k.webp 1920w, /winter/mountains-4k.webp 3840w" sizes="max(100vw, 1180px)" width={3840} height={948} />
        {/* eslint-disable-next-line @next/next/no-img-element -- laid exactly over the mountains */}
        <img className="wn-range wn-range-light" alt="" src="/winter/mountains-light.webp" width={3840} height={948} />
      </div>
      <GlassLens />
    </>
  );
}

/** A few stars that slowly brighten and fade: left %, top %, size, seconds. */
const TWINKLES: [number, number, number, number][] = [
  [8, 9, 3, 5.2], [19, 22, 2.5, 6.8], [27, 6, 3, 4.6], [36, 17, 2.5, 7.4], [44, 8, 3.5, 5.8], [53, 25, 2.5, 6.2],
  [61, 12, 3, 7.1], [70, 5, 2.5, 4.9], [79, 19, 3, 6.5], [88, 10, 3.5, 5.5], [95, 27, 2.5, 7.8], [13, 38, 2.5, 6.9], [66, 34, 2.5, 5.1], [91, 41, 3, 6.4],
];

/* ---------- Stars: drawn once, and again when the window changes size ---------- */

function paintStars(cv: HTMLCanvasElement) {
  const draw = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext("2d");
    if (!g) return;
    g.scale(dpr, dpr);
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const count = Math.round((w * h) / 280);
    for (let i = 0; i < count; i++) {
      const x = rnd() * w;
      const y = rnd() * h * 0.86;
      // more of them along a faint band across the sky, like the Milky Way
      const band = Math.exp(-(((y - (h * 0.75 - x * 0.42)) / (h * 0.26)) ** 2));
      if (rnd() > 0.34 + 0.66 * band) continue;
      const bright = Math.pow(rnd(), 22);
      const r = 0.28 + rnd() * 0.26 + bright * 0.75;
      const a = (0.1 + 0.52 * Math.pow(rnd(), 2.2) + bright * 0.5) * (1 - (y / h) * 0.45);
      const c = rnd();
      const rgb = c > 0.8 ? "255,236,214" : c > 0.45 ? "205,224,255" : "240,246,255";
      if (bright > 0.5) {
        const halo = g.createRadialGradient(x, y, 0, x, y, r * 5);
        halo.addColorStop(0, `rgba(${rgb},${a * 0.45})`);
        halo.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = halo;
        g.beginPath();
        g.arc(x, y, r * 5, 0, 7);
        g.fill();
      }
      g.fillStyle = `rgba(${rgb},${a})`;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
  };
  draw();
  let t = 0;
  const onResize = () => {
    window.clearTimeout(t);
    t = window.setTimeout(draw, 150);
  };
  window.addEventListener("resize", onResize);
  return () => {
    window.removeEventListener("resize", onResize);
    window.clearTimeout(t);
  };
}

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
      if (now - before > 34 && now - before < 400) slow++;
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

/* ---------- Santa ---------- */

type Flight = { start: number; seconds: number; top: number; rise: number };
/** Kept outside the component, so a flight goes on when the student opens another page. */
let flight: Flight | null = null;
let nextFlight = 0;
const wait = () => 38000 + Math.random() * 42000;

function runSanta(cv: HTMLCanvasElement) {
  const g = cv.getContext("2d");
  const sheet = document.createElement("canvas");
  const s = sheet.getContext("2d");
  if (!g || !s) return;
  let raf = 0;
  let timer = 0;
  let dust: { x: number; y: number; vx: number; vy: number; born: number; life: number; r: number; gold: boolean }[] = [];
  let last = 0;

  const fly = (now: number) => {
    if (!flight) return;
    const w = window.innerWidth;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = Math.min(430, Math.max(230, w * 0.27)) / (TEAM.left + TEAM.right); // screen pixels per unit
    const boxH = Math.round(Math.min(window.innerHeight, flight.top + 130));
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(boxH * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(boxH * dpr);
      cv.style.height = `${boxH}px`;
    }
    const k = (now - flight.start) / (flight.seconds * 1000);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, boxH);
    if (k >= 1.18) {
      // out of sight, and the last of the dust has gone
      flight = null;
      dust = [];
      nextFlight = now + wait();
      cv.width = cv.height = 1;
      timer = window.setTimeout(check, 1000);
      return;
    }
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    const t = now / 1000;
    const x = -TEAM.right * size - 20 + k * (w + (TEAM.left + TEAM.right) * size + 40);
    const arc = (u: number) => flight!.top - Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) * flight!.rise;
    const y = arc(k) + Math.sin(t * 0.9) * 3;
    const tilt = Math.atan2(arc(k + 0.02) - arc(k), 0.02 * w) * 0.8;

    // the dust the sleigh leaves behind
    if (k < 1 && Math.random() < dt * 85) {
      const life = 1.5 + Math.random() * 1.9;
      dust.push({ x: x - 60 * size + Math.random() * 30 * size, y: y + (18 + Math.random() * 26) * size, vx: 8 + Math.random() * 22, vy: 3 + Math.random() * 10, born: t, life, r: 0.5 + Math.random() * 1.1, gold: Math.random() < 0.6 });
    }
    g.globalCompositeOperation = "lighter";
    dust = dust.filter((p) => t - p.born < p.life);
    for (const p of dust) {
      const u = (t - p.born) / p.life;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = (1 - u) * (0.55 + 0.45 * Math.sin(t * 11 + p.born * 50));
      const rgb = p.gold ? "255,222,150" : "205,244,255";
      g.fillStyle = `rgba(${rgb},${a * 0.22})`;
      g.beginPath();
      g.arc(p.x, p.y, p.r * 3.4, 0, 7);
      g.fill();
      g.fillStyle = `rgba(${rgb},${a})`;
      g.beginPath();
      g.arc(p.x, p.y, p.r * 0.8, 0, 7);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";

    // the team is drawn on its own sheet first, so the night can darken it to a near silhouette
    const px = size * dpr;
    const sw = Math.ceil((TEAM.left + TEAM.right) * px);
    const sheetH = Math.ceil((TEAM.up + TEAM.down) * px);
    if (sheet.width !== sw || sheet.height !== sheetH) {
      sheet.width = sw;
      sheet.height = sheetH;
    }
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = "source-over";
    s.clearRect(0, 0, sw, sheetH);
    s.setTransform(px, 0, 0, px, TEAM.left * px, TEAM.up * px);
    drawTeam(s, t);
    s.globalCompositeOperation = "source-atop";
    s.fillStyle = "rgba(3,14,24,0.36)";
    s.fillRect(-TEAM.left, -TEAM.up, TEAM.left + TEAM.right, TEAM.up + TEAM.down);
    s.globalCompositeOperation = "source-over";
    drawLights(s, t);
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    g.drawImage(sheet, -TEAM.left * size, -TEAM.up * size, sw / dpr, sheetH / dpr);
    g.restore();
    raf = requestAnimationFrame(fly);
  };

  const check = () => {
    window.clearTimeout(timer);
    const now = performance.now();
    if (!nextFlight) nextFlight = now + 6000; // the first one soon after the page opens
    if (!flight && now >= nextFlight && !document.hidden) {
      const w = window.innerWidth;
      const size = Math.min(430, Math.max(230, w * 0.27)) / (TEAM.left + TEAM.right);
      // high up, so it passes over the page title where no card covers it
      // (the login page has a bar on top, and on phones its card fills the upper half)
      const bar = document.querySelector<HTMLElement>("main > header.border-b")?.offsetHeight ?? 0;
      const top = bar && w < 640 ? window.innerHeight * 0.62 : bar + TEAM.up * size * 0.82 + 26 + Math.random() * 34;
      flight = { start: now, seconds: Math.min(17, Math.max(10, w / 95)), top, rise: 8 + Math.random() * 22 };
    }
    if (flight) {
      last = 0;
      raf = requestAnimationFrame(fly);
    } else timer = window.setTimeout(check, 1000);
  };
  check();
  return () => {
    window.clearTimeout(timer);
    cancelAnimationFrame(raf);
  };
}
