import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/core/design/ui";
import { dayFlake, FLAKE_R, nightFlake } from "./snowflake-shape";

/**
 * Winter drawings (owner request 5 Dec 2026: "use decorations in my photos, even socks"). Our own
 * drawings in the spirit of the owner's photos, never the photos themselves: ceramic snowmen with
 * glowing eyes and buttons and a gold velvet bow, cable-knit stockings with fur cuffs, a frosted
 * (flocked) tree with warm lights and pearl strands, gold reindeer, white pillar candles, a striped
 * vase with white berry branches, a candle in a glass, pinecones, and the two snowflakes.
 *
 * Shading is done with see-through white and black layers, so no SVG ids are needed and any number
 * of copies can sit on one page. Every piece can stand alone (`<Stocking size={40} />`) or be placed
 * inside a bigger drawing (`<Stocking at={[x, y, width]} />`). Decoration only: hidden from screen
 * readers.
 */

type Placed = {
  /** Height in pixels when used on its own. */
  size?: number;
  /** Inside another drawing: x, y and width in that drawing's units. */
  at?: [number, number, number];
  className?: string;
  style?: CSSProperties;
  /** Lift and drift when the pointer touches it (default on; "behind" for the background scene). */
  float?: boolean | "behind";
};

function Art({ w, h, size, at, className, style, children, float = true }: Placed & { w: number; h: number; children: ReactNode }) {
  const floatProps = float ? { "data-float": float === "behind" ? "behind" : "lift" } : {};
  if (at) {
    const [x, y, width] = at;
    return (
      <g className="wm-float" {...floatProps}>
        <g className="wm-bobber">
          <svg x={x} y={y} width={width} height={(width * h) / w} viewBox={`0 0 ${w} ${h}`} overflow="visible">
            {children}
          </svg>
        </g>
      </g>
    );
  }
  const height = size ?? h;
  return (
    <svg aria-hidden="true" width={(height * w) / h} height={height} viewBox={`0 0 ${w} ${h}`} overflow="visible" className={cn("wm-float shrink-0", className)} style={style} {...floatProps}>
      <g className="wm-bobber">{children}</g>
    </svg>
  );
}

/** A repeatable "random" number from 0 to 1, the same on the server and in every browser. */
export function seeded(i: number, salt: number): number {
  let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** A warm little light: a soft glow with a bright center. */
function Glow({ x, y, r = 1.6, color = "#fff3cc", halo = "#ffd98a", flicker = false, delay = 0 }: { x: number; y: number; r?: number; color?: string; halo?: string; flicker?: boolean; delay?: number }) {
  return (
    <g className={flicker ? "wm-flicker" : undefined} style={flicker ? { animationDelay: `${-delay}s` } : undefined}>
      <circle cx={x} cy={y} r={r * 3.2} fill={halo} opacity="0.16" />
      <circle cx={x} cy={y} r={r * 1.9} fill={halo} opacity="0.32" />
      <circle cx={x} cy={y} r={r} fill={color} />
    </g>
  );
}

/* ---------- Snowflakes ---------- */

const DAY = dayFlake();
const NIGHT = nightFlake();
const FLAKE_VIEW = `${-FLAKE_R} ${-FLAKE_R} ${FLAKE_R * 2} ${FLAKE_R * 2}`;

function DayFlakeShape() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      <circle r="34" fill="var(--wm-flake-glow, #dfe8ff)" opacity="0.14" />
      <path d={DAY.arms} stroke="var(--wm-flake-edge, #9fb6e6)" strokeWidth="6" opacity="0.55" />
      <path d={DAY.arms} stroke="var(--wm-flake, #ffffff)" strokeWidth="2.6" />
      <path d={DAY.tips} fill="var(--wm-flake, #ffffff)" stroke="var(--wm-flake, #ffffff)" strokeWidth="1" />
      <path d={DAY.core} stroke="var(--wm-flake, #ffffff)" strokeWidth="2" />
    </g>
  );
}

function NightFlakeShape() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <circle r="30" fill="var(--wm-night-glow, #7fa0c4)" opacity="0.12" />
      <path d={NIGHT.plates} fill="var(--wm-night-plate, #9fbbd8)" fillOpacity="0.3" stroke="var(--wm-night-flake, #eef5ff)" strokeWidth="1.3" />
      <path d={NIGHT.ridges} fill="none" stroke="var(--wm-night-flake, #eef5ff)" strokeWidth="0.9" opacity="0.85" />
      <path d={NIGHT.core} fill="var(--wm-night-flake, #eef5ff)" fillOpacity="0.35" stroke="var(--wm-night-flake, #eef5ff)" strokeWidth="1.2" />
    </g>
  );
}

/**
 * A snowflake. `auto` draws the day crystal in light mode and the night crystal in dark mode
 * (and inside always-dark bands), switched by CSS (`.wm-day` / `.wm-night`).
 */
export function Snowflake({ kind = "auto", size = 32, className, style }: { kind?: "day" | "night" | "auto"; size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox={FLAKE_VIEW} overflow="visible" className={cn("shrink-0", className)} style={style}>
      {kind !== "night" ? (
        <g className={kind === "auto" ? "wm-day" : undefined}>
          <DayFlakeShape />
        </g>
      ) : null}
      {kind !== "day" ? (
        <g className={kind === "auto" ? "wm-night" : undefined}>
          <NightFlakeShape />
        </g>
      ) : null}
    </svg>
  );
}

/* ---------- Stocking (cable knit, fur cuff) ---------- */

export function Stocking(p: Placed & { tone?: "cream" | "white" }) {
  const knit = p.tone === "white" ? "#f6f3ee" : "#ede5d8";
  const cable = p.tone === "white" ? "#ddd5c9" : "#d3c6b2";
  const cables = [15.5, 25.5];
  return (
    <Art w={44} h={80} {...p}>
      {/* hanging loop */}
      <path d="M21 13 C 16 2, 28 1, 24 12" fill="none" stroke="#8b6b4d" strokeWidth="1.8" strokeLinecap="round" />
      {/* leg and foot, toe pointing left */}
      <path d="M10 18 H 33 V 50 C 33 66 26 75 13 75 H 7 C 0.5 75 -0.5 66 4.5 62.5 C 8.5 59.5 10 56.5 10 51 Z" fill={knit} />
      {/* cables */}
      {cables.map((x) => (
        <path
          key={x}
          d={Array.from({ length: 6 }, (_, i) => `M${x - 2.6} ${26 + i * 6} C ${x + 2.6} ${28 + i * 6}, ${x + 2.6} ${30 + i * 6}, ${x - 2.6} ${32 + i * 6} M${x + 2.6} ${26 + i * 6} C ${x - 2.6} ${28 + i * 6}, ${x - 2.6} ${30 + i * 6}, ${x + 2.6} ${32 + i * 6}`).join(" ")}
          fill="none"
          stroke={cable}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      ))}
      <path d="M20.5 26 V 60 M30.5 26 V 52" stroke={cable} strokeWidth="1" strokeDasharray="1 2.6" strokeLinecap="round" />
      {/* ribbing around the foot */}
      <path d="M5 66 C 9 68 14 68.5 19 67.5" fill="none" stroke={cable} strokeWidth="1.2" strokeLinecap="round" />
      {/* shade on the right and under the foot */}
      <path d="M27.5 18 H 33 V 50 C 33 66 26 75 13 75 H 9 C 20 72 27.5 64 27.5 50 Z" fill="#3b2a1a" opacity="0.08" />
      {/* faux fur cuff */}
      <path d="M7.5 14 q 2 -4 5 -1.6 q 3 -4 6 -1.2 q 3 -4 6 -1.2 q 3 -4 6 -1 q 3.4 -3 6.4 1 V 23 q -2.4 3.6 -5.4 1.6 q -3 3.6 -6 1.2 q -3 3.6 -6 1.2 q -3 3.6 -6 1.2 q -3.4 3.2 -6 -1.4 Z" fill="#6f4f36" />
      <path d="M10 13 q 3 -2 5 0 M17 12 q 3 -2 5 0 M24 12 q 3 -2 5 0 M31 12.5 q 2.4 -1.6 4.4 0.6" fill="none" stroke="#a07f60" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M11 17 l -1 3 M15 16.5 l 0.6 3.4 M19.5 17 l -0.8 3.2 M24 16.6 l 0.6 3.4 M28.5 17 l -0.8 3.2 M33 16.6 l 0.6 3.2" stroke="#4f3624" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M9 21.5 q 3 2.4 6 0.6 q 3 2.4 6 0.6 q 3 2.4 6 0.6 q 3 2.4 6 0.6" fill="none" stroke="#8d6c4f" strokeWidth="1" strokeLinecap="round" opacity="0.8" />
    </Art>
  );
}

/* ---------- Ceramic snowman (glowing eyes and buttons, optional gold bow) ---------- */

export function Snowman(p: Placed & { bow?: boolean; flicker?: boolean }) {
  const ceramic = "#f3eee6";
  const smile: [number, number][] = [[24.6, 44.6], [27.2, 46.2], [30, 46.8], [32.8, 46.2], [35.4, 44.6]];
  return (
    <Art w={60} h={100} {...p}>
      <ellipse cx="30" cy="96.5" rx="22" ry="3" fill="#0b1626" opacity="0.14" />
      {/* body */}
      <circle cx="30" cy="72" r="24" fill={ceramic} />
      <path d="M30 48 A 24 24 0 0 1 30 96 A 30 30 0 0 0 30 48 Z" fill="#5b4a36" opacity="0.08" />
      <ellipse cx="21" cy="62" rx="8" ry="6" fill="#ffffff" opacity="0.6" />
      {/* head */}
      <circle cx="30" cy="39" r="15" fill={ceramic} />
      <path d="M30 24 A 15 15 0 0 1 30 54 A 19 19 0 0 0 30 24 Z" fill="#5b4a36" opacity="0.08" />
      <ellipse cx="24.5" cy="33" rx="4.6" ry="3.4" fill="#ffffff" opacity="0.6" />
      {/* top hat */}
      <rect x="19.5" y="6" width="21" height="20" rx="2" fill="#f1ebe1" />
      <rect x="34" y="6" width="6.5" height="20" rx="2" fill="#5b4a36" opacity="0.07" />
      <ellipse cx="30" cy="6" rx="10.5" ry="2.4" fill="#faf7f2" />
      <ellipse cx="30" cy="25.5" rx="17" ry="3.6" fill="#ebe4d8" />
      <ellipse cx="30" cy="24.6" rx="17" ry="2.2" fill="#f6f1ea" />
      {/* glowing cut-outs */}
      <Glow x={25.2} y={36.5} r={1.9} color="#ffc65e" halo="#ffb238" flicker={p.flicker} />
      <Glow x={34.8} y={36.5} r={1.9} color="#ffc65e" halo="#ffb238" flicker={p.flicker} delay={0.6} />
      <ellipse cx="30" cy="41.4" rx="1.9" ry="1.5" fill="#e9e1d4" />
      {smile.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="0.95" fill="#ffc65e" />
      ))}
      {[60, 70, 80].map((y, i) => (
        <Glow key={y} x={30} y={y} r={2.1} color="#ffc65e" halo="#ffb238" flicker={p.flicker} delay={0.3 + i * 0.5} />
      ))}
      {p.bow ? (
        <g>
          <path d="M29 54 L 23.5 67 L 26.6 65.6 L 27.6 68.6 L 31 55 Z" fill="#a8844d" />
          <path d="M31 54 L 36.5 67 L 33.4 65.6 L 32.4 68.6 L 29 55 Z" fill="#b8955c" />
          <path d="M30 53.5 C 22 45, 15 50, 17.6 55.4 C 20 60.6, 26 57.6, 30 53.5 Z" fill="#c09d63" />
          <path d="M30 53.5 C 38 45, 45 50, 42.4 55.4 C 40 60.6, 34 57.6, 30 53.5 Z" fill="#b28f56" />
          <path d="M20 51.6 C 22.6 50.4 25.6 51 27.6 53" fill="none" stroke="#e2c891" strokeWidth="1.1" strokeLinecap="round" opacity="0.8" />
          <ellipse cx="30" cy="53.8" rx="2.9" ry="2.6" fill="#9c7944" />
        </g>
      ) : null}
    </Art>
  );
}

/* ---------- Frosted (flocked) tree with warm lights, pearl strands and pinecones ---------- */

const TIERS = 8;
function tierPath(i: number): string {
  const yTop = 10 + i * 18.5;
  const yBot = yTop + 34;
  const w = 11 + i * 6.4;
  const bumps = 3 + Math.floor(i / 2);
  let d = `M60 ${yTop} C ${60 - w * 0.3} ${yTop + 11} ${60 - w * 0.78} ${yBot - 8} ${60 - w} ${yBot + 2}`;
  const step = (w * 2) / bumps;
  for (let k = 0; k < bumps; k++) {
    const x0 = 60 - w + k * step;
    d += ` Q ${x0 + step / 2} ${yBot - 6} ${x0 + step} ${yBot + (k === bumps - 1 ? 2 : 0)}`;
  }
  d += ` C ${60 + w * 0.78} ${yBot - 8} ${60 + w * 0.3} ${yTop + 11} 60 ${yTop} Z`;
  return d;
}
function frostPath(i: number): string {
  const yTop = 10 + i * 18.5;
  const yBot = yTop + 34;
  const w = 11 + i * 6.4;
  const bumps = 3 + Math.floor(i / 2);
  const step = (w * 2) / bumps;
  let d = `M${60 - w} ${yBot + 2}`;
  for (let k = 0; k < bumps; k++) {
    const x0 = 60 - w + k * step;
    d += ` Q ${x0 + step / 2} ${yBot - 6} ${x0 + step} ${yBot + (k === bumps - 1 ? 2 : 0)}`;
  }
  return d;
}
/** Points inside the tree, the same every time. */
function treeSpots(count: number, salt: number): [number, number][] {
  return Array.from({ length: count }, (_, k) => {
    const y = 26 + seeded(k, salt) * 140;
    const half = Math.max(4, ((y - 10) / 160) * 56 - 6);
    const x = 60 + (seeded(k, salt + 1) * 2 - 1) * half;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  });
}
const TREE_LIGHTS = treeSpots(26, 31);
const TREE_FROST = treeSpots(34, 47);
const TREE_CONES = treeSpots(5, 63);

export function FrostedTree(p: Placed & { flicker?: boolean }) {
  return (
    <Art w={120} h={204} {...p}>
      <ellipse cx="60" cy="201" rx="40" ry="3.4" fill="#0b1626" opacity="0.14" />
      {/* brass pot */}
      <path d="M42 174 H 78 L 74 199 H 46 Z" fill="#b48d46" />
      <rect x="40" y="171" width="40" height="6" rx="1.5" fill="#c9a45d" />
      <path d="M47 178 L 50 197" stroke="#e7cf93" strokeWidth="2.4" strokeLinecap="round" opacity="0.55" />
      <path d="M68 177 H 78 L 74 199 H 66 Z" fill="#3b2a12" opacity="0.14" />
      {/* tiers, bottom first so the upper ones lie on top */}
      {Array.from({ length: TIERS }, (_, n) => TIERS - 1 - n).map((i) => (
        <g key={i}>
          <path d={tierPath(i)} fill={i % 2 ? "#566f60" : "#5f786a"} />
          <path d={tierPath(i)} fill="#ffffff" opacity="0.16" />
          <path d={frostPath(i)} fill="none" stroke="#f7fafc" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.92" />
        </g>
      ))}
      {/* flocking */}
      {TREE_FROST.map(([x, y], k) => (
        <ellipse key={k} cx={x} cy={y} rx={2.6 + seeded(k, 5) * 3} ry={1.4 + seeded(k, 6) * 1.6} fill="#f7fafc" opacity={0.7 + seeded(k, 7) * 0.3} />
      ))}
      {/* pearl strands */}
      <path d="M34 92 Q 62 106 88 90" fill="none" stroke="#fbf8f1" strokeWidth="2.2" strokeDasharray="0 4.4" strokeLinecap="round" />
      <path d="M22 140 Q 60 158 100 136" fill="none" stroke="#fbf8f1" strokeWidth="2.2" strokeDasharray="0 4.4" strokeLinecap="round" />
      <path d="M45 58 Q 62 66 76 56" fill="none" stroke="#fbf8f1" strokeWidth="2" strokeDasharray="0 4.2" strokeLinecap="round" />
      {/* pinecones */}
      {TREE_CONES.map(([x, y], k) => (
        <g key={k}>
          <ellipse cx={x} cy={y} rx="2.6" ry="3.6" fill="#6b4a30" />
          <path d={`M${x - 2} ${y - 1} h 4 M${x - 2.2} ${y + 1.2} h 4.4`} stroke="#9b7752" strokeWidth="0.8" />
          <circle cx={x} cy={y - 3} r="1.1" fill="#f7fafc" />
        </g>
      ))}
      {/* warm lights */}
      {TREE_LIGHTS.map(([x, y], k) => (
        <Glow key={k} x={x} y={y} r={1.35} flicker={p.flicker && k % 3 === 0} delay={k * 0.37} />
      ))}
      {/* frosted top sprig */}
      <path d="M60 2 L 60 14 M60 6 L 55 2 M60 6 L 65 2" stroke="#f7fafc" strokeWidth="2.2" strokeLinecap="round" />
    </Art>
  );
}

/* ---------- Gold reindeer ---------- */

export function Reindeer(p: Placed & { flip?: boolean }) {
  const gold = "#c9a24e";
  return (
    <Art w={70} h={82} {...p}>
      <g transform={p.flip ? "translate(70 0) scale(-1 1)" : undefined}>
        <ellipse cx="40" cy="79.5" rx="22" ry="2.4" fill="#0b1626" opacity="0.14" />
        {/* antlers */}
        <path d="M17 16 C 14 9 17 4 22 1 M17.6 10 L 12 6.4 M19.4 6 L 16.6 0.6 M20.6 15.4 C 24.6 9.4 28.6 8 32 4.2 M26.4 8.6 L 27.8 2.6" fill="none" stroke={gold} strokeWidth="1.7" strokeLinecap="round" />
        {/* legs */}
        <path d="M29 50 L 27 78 M33.6 51 L 33 78 M48 51 L 50 78 M53 49 L 56 77.6" stroke={gold} strokeWidth="2.6" strokeLinecap="round" />
        {/* body and neck */}
        <ellipse cx="41" cy="45" rx="18" ry="9.4" fill={gold} />
        <path d="M23.5 42 L 15.6 20.6 L 22.4 18.6 L 32 39 Z" fill={gold} />
        {/* head */}
        <ellipse cx="15.8" cy="20.4" rx="7" ry="4.4" transform="rotate(-14 15.8 20.4)" fill={gold} />
        <path d="M20 15.6 L 24.6 12.2 L 22.6 17.4 Z" fill={gold} />
        <path d="M58 41 q 4 -1.4 4.6 1.6 q -2 0.6 -4 1.2 Z" fill={gold} />
        {/* shine and shade */}
        <path d="M28 40.6 C 34 36.4 46 35.4 55 38.4" fill="none" stroke="#f0dca6" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />
        <path d="M23.4 45.6 C 34 55.6 52 55.6 59 45" fill="#6f531c" opacity="0.2" />
        <circle cx="12.6" cy="19.8" r="0.9" fill="#5a4214" />
      </g>
    </Art>
  );
}

/* ---------- Candles ---------- */

function Flame({ x, y, flicker = true }: { x: number; y: number; flicker?: boolean }) {
  return (
    <g className={flicker ? "wm-flame" : undefined} style={{ transformOrigin: `${x}px ${y + 6}px` }}>
      <circle cx={x} cy={y} r="10" fill="#ffcf7a" opacity="0.13" />
      <circle cx={x} cy={y} r="5.4" fill="#ffcf7a" opacity="0.22" />
      <path d={`M${x} ${y - 6.6} C ${x + 3.4} ${y - 2} ${x + 3} ${y + 3.6} ${x} ${y + 4.4} C ${x - 3} ${y + 3.6} ${x - 3.4} ${y - 2} ${x} ${y - 6.6} Z`} fill="#ffc35a" />
      <path d={`M${x} ${y - 2.6} C ${x + 1.4} ${y - 0.4} ${x + 1.2} ${y + 2.4} ${x} ${y + 3} C ${x - 1.2} ${y + 2.4} ${x - 1.4} ${y - 0.4} ${x} ${y - 2.6} Z`} fill="#fff4d2" />
    </g>
  );
}

/** A white pillar candle on a white turned candlestick. `tall` sets the candlestick's height. */
export function PillarCandle(p: Placed & { tall?: number; flicker?: boolean }) {
  const t = p.tall ?? 40;
  const h = 34 + t + 14;
  const top = 14;
  const stickTop = top + 34;
  return (
    <Art w={32} h={h} {...p}>
      <ellipse cx="16" cy={h - 1.6} rx="12" ry="1.8" fill="#0b1626" opacity="0.14" />
      {/* candle */}
      <rect x="9" y={top} width="14" height="34" rx="2" fill="#f7f3ec" />
      <rect x="18" y={top} width="5" height="34" rx="2" fill="#5b4a36" opacity="0.08" />
      <ellipse cx="16" cy={top} rx="7" ry="1.6" fill="#fffdf8" />
      <path d={`M16 ${top} v -4`} stroke="#3a2c20" strokeWidth="1" strokeLinecap="round" />
      <Flame x={16} y={top - 9} flicker={p.flicker} />
      {/* candlestick */}
      <ellipse cx="16" cy={stickTop + 1} rx="10" ry="2.2" fill="#efe9df" />
      <path
        d={`M12 ${stickTop + 2} C 12 ${stickTop + t * 0.2} 9.6 ${stickTop + t * 0.3} 9.6 ${stickTop + t * 0.42} C 9.6 ${stickTop + t * 0.55} 13 ${stickTop + t * 0.6} 13 ${stickTop + t * 0.74} L 13 ${stickTop + t * 0.86} C 8 ${stickTop + t * 0.92} 5 ${stickTop + t + 4} 5 ${stickTop + t + 8} H 27 C 27 ${stickTop + t + 4} 24 ${stickTop + t * 0.92} 19 ${stickTop + t * 0.86} L 19 ${stickTop + t * 0.74} C 19 ${stickTop + t * 0.6} 22.4 ${stickTop + t * 0.55} 22.4 ${stickTop + t * 0.42} C 22.4 ${stickTop + t * 0.3} 20 ${stickTop + t * 0.2} 20 ${stickTop + 2} Z`}
        fill="#f4efe7"
      />
      <path d={`M17.5 ${stickTop + 3} V ${stickTop + t + 8} H 27 C 27 ${stickTop + t + 4} 24 ${stickTop + t * 0.92} 19 ${stickTop + t * 0.86} L 19 ${stickTop + t * 0.74} C 19 ${stickTop + t * 0.6} 22.4 ${stickTop + t * 0.55} 22.4 ${stickTop + t * 0.42} C 22.4 ${stickTop + t * 0.3} 20 ${stickTop + t * 0.2} 20 ${stickTop + 2} Z`} fill="#5b4a36" opacity="0.07" />
    </Art>
  );
}

/** A candle glowing inside a glass. */
export function GlassCandle(p: Placed & { flicker?: boolean }) {
  return (
    <Art w={36} h={50} {...p}>
      <ellipse cx="18" cy="48.6" rx="15" ry="1.8" fill="#0b1626" opacity="0.14" />
      <circle cx="18" cy="28" r="16" fill="#ffd28a" opacity="0.14" />
      <rect x="11" y="28" width="14" height="18" rx="2" fill="#f7f1e6" />
      <Flame x={18} y={21} flicker={p.flicker} />
      <path d="M5 8 C 4 22 4 36 6 46 Q 18 49 30 46 C 32 36 32 22 31 8" fill="#ffffff" fillOpacity="0.09" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.2" />
      <ellipse cx="18" cy="8" rx="13" ry="2.2" fill="none" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.2" />
      <path d="M8.6 13 C 8 22 8 32 9.6 42" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity="0.4" />
    </Art>
  );
}

/* ---------- Striped vase with white berry branches ---------- */

const BERRIES = Array.from({ length: 30 }, (_, k): [number, number] => {
  const branch = k % 3;
  const t = 0.35 + seeded(k, 71) * 0.65;
  const x0 = [25, 25, 25][branch];
  const tips: [number, number][] = [[10, 6], [27, 0], [42, 10]];
  const [tx, ty] = tips[branch];
  const x = x0 + (tx - x0) * t + (seeded(k, 72) * 2 - 1) * 4;
  const y = 50 + (ty - 50) * t + (seeded(k, 73) * 2 - 1) * 3;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
});

export function BerryVase(p: Placed) {
  return (
    <Art w={50} h={112} {...p}>
      <ellipse cx="25" cy="110" rx="15" ry="2" fill="#0b1626" opacity="0.14" />
      {/* branches */}
      <path d="M25 56 C 22 40 15 22 10 6 M25 56 C 26 36 26 16 27 0 M25 56 C 30 40 37 24 42 10 M17 28 L 11 24 M26 30 L 31 26 M34 30 L 39 30" fill="none" stroke="#8a6a4e" strokeWidth="1.3" strokeLinecap="round" />
      {BERRIES.map(([x, y], k) => (
        <circle key={k} cx={x} cy={y} r={1.6 + seeded(k, 74) * 0.9} fill="#fbf9f4" />
      ))}
      {/* vase */}
      <path d="M19 52 H 31 C 31 58 29 60 29 63 C 29 68 41 74 41 88 C 41 102 34 109 25 109 C 16 109 9 102 9 88 C 9 74 21 68 21 63 C 21 60 19 58 19 52 Z" fill="#efe7d8" />
      {/* gold stripes */}
      {[-12, -6, 0, 6, 12].map((dx) => (
        <path key={dx} d={`M${25 + dx * 0.2} 54 C ${25 + dx * 0.2} 62 ${25 + dx * 0.25} 66 ${25 + dx * 0.4} 69 C ${25 + dx * 0.95} 76 ${25 + dx * 1.15} 92 ${25 + dx * 0.75} 107`} fill="none" stroke="#b89451" strokeWidth="1.5" />
      ))}
      <path d="M31 52 C 31 58 29 60 29 63 C 29 68 41 74 41 88 C 41 102 34 109 25 109 C 32 104 35 96 35 88 C 35 76 26 70 26 63 C 26 60 28 57 28 52 Z" fill="#5b4a36" opacity="0.08" />
      <ellipse cx="25" cy="52" rx="6" ry="1.4" fill="#f8f3e9" />
    </Art>
  );
}

/* ---------- Pinecone ---------- */

export function Pinecone(p: Placed & { tilt?: number }) {
  return (
    <Art w={22} h={30} {...p}>
      <g transform={`rotate(${p.tilt ?? 0} 11 15)`}>
        <ellipse cx="11" cy="16" rx="8" ry="12" fill="#6b4a30" />
        {[7, 11, 15, 19, 23].map((y, i) => (
          <path key={y} d={`M${4 + (i % 2)} ${y} Q 11 ${y + 3.4} ${18 - (i % 2)} ${y}`} fill="none" stroke="#9b7752" strokeWidth="1.3" />
        ))}
        <path d="M6 9 q 2 -2 4 0 M12 8 q 2 -2 4 0 M5 15 q 2 -2 4 0 M13 15 q 2 -2 4 0" fill="none" stroke="#f4f7fa" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M11 4 V 1" stroke="#5a3e28" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </Art>
  );
}

/* ---------- More pieces (owner request 5 Dec 2026, 07:45: "not enough decorations ... add more of
   different types, but not too much"). Picked from Scandinavian / cozy winter decor: glass baubles,
   gold bells, a paper star lantern, a frosted wreath, knit mittens, lit ceramic houses, a metal
   lantern, kraft-paper gifts, a cocoa mug, birch-log candles and snowy pines. ---------- */

const BAUBLE: Record<"ice" | "white" | "gold", { base: string; band: string; dots: string }> = {
  ice: { base: "#cfe0f2", band: "#ffffff", dots: "#ffffff" },
  white: { base: "#f4f0e8", band: "#c9a24e", dots: "#c9a24e" },
  gold: { base: "#cfa955", band: "#f3e2b0", dots: "#f6e7bd" },
};

/** A glass bauble on a short loop. */
export function Bauble(p: Placed & { tone?: "ice" | "white" | "gold" }) {
  const c = BAUBLE[p.tone ?? "ice"];
  return (
    <Art w={30} h={44} {...p}>
      <path d="M15 0 C 12 0 12 5 15 6 C 18 5 18 0 15 0" fill="none" stroke="#b8955c" strokeWidth="1.2" />
      <rect x="11" y="6" width="8" height="5" rx="1.2" fill="#c9a45d" />
      <path d="M12 7 V 10.4 M15 7 V 10.4 M18 7 V 10.4" stroke="#8d6f3a" strokeWidth="0.7" />
      <circle cx="15" cy="27" r="14" fill={c.base} />
      <path d="M1.6 25 Q 15 31 28.4 25" fill="none" stroke={c.band} strokeWidth="2.4" opacity="0.9" />
      <path d="M2.4 30 Q 15 36 27.6 30" fill="none" stroke={c.dots} strokeWidth="1.6" strokeDasharray="0 3.4" strokeLinecap="round" />
      <path d="M15 13 A 14 14 0 0 1 15 41 A 18 18 0 0 0 15 13 Z" fill="#14213a" opacity="0.1" />
      <ellipse cx="10" cy="20" rx="4.4" ry="3" transform="rotate(-30 10 20)" fill="#ffffff" opacity="0.75" />
      <circle cx="7.6" cy="25" r="1" fill="#ffffff" opacity="0.8" />
    </Art>
  );
}

function bellPath(bx: number, by: number): string {
  return `M${bx - 2} ${by} C ${bx - 8} ${by + 2} ${bx - 9} ${by + 10} ${bx - 11.5} ${by + 16.5} Q ${bx} ${by + 20} ${bx + 11.5} ${by + 16.5} C ${bx + 9} ${by + 10} ${bx + 8} ${by + 2} ${bx + 2} ${by} Z`;
}

/** Two gold bells under a velvet bow. */
export function Bells(p: Placed) {
  const gold = "#d0aa55";
  return (
    <Art w={44} h={48} {...p}>
      {[[-16, 12], [16, 32]].map(([deg, bx]) => (
        <g key={bx} transform={`rotate(${deg} ${bx} 14)`}>
          <circle cx={bx} cy="32" r="2.4" fill="#a88238" />
          <path d={bellPath(bx, 14)} fill={gold} />
          <path d={`M${bx - 6} ${17} C ${bx - 8} ${22} ${bx - 9} ${26} ${bx - 9.6} ${29}`} fill="none" stroke="#f3e1ad" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
          <path d={`M${bx + 4} ${15} C ${bx + 8} ${20} ${bx + 9} ${26} ${bx + 11} ${30} Q ${bx + 6} ${32.4} ${bx + 1} ${33}`} fill="#6f531c" opacity="0.2" />
          <path d={`M${bx - 11.5} ${30.5} Q ${bx} ${34} ${bx + 11.5} ${30.5}`} fill="none" stroke="#b48d46" strokeWidth="1.4" />
        </g>
      ))}
      {/* bow */}
      <path d="M22 11 C 14 2, 6 6, 9 12 C 11.6 17, 18 14, 22 11 Z" fill="#c09d63" />
      <path d="M22 11 C 30 2, 38 6, 35 12 C 32.4 17, 26 14, 22 11 Z" fill="#b28f56" />
      <ellipse cx="22" cy="11.4" rx="3" ry="2.7" fill="#9c7944" />
      <path d="M22 0 V 8" stroke="#b8955c" strokeWidth="1.2" />
    </Art>
  );
}

/** A Swedish paper star lantern, glowing warm from inside. */
export function StarLantern(p: Placed) {
  const cx = 24;
  const cy = 30;
  const points = Array.from({ length: 6 }, (_, k) => {
    const a = ((k * 60 - 90) * Math.PI) / 180;
    const l = (((k * 60 - 120) * Math.PI) / 180);
    const r = (((k * 60 - 60) * Math.PI) / 180);
    const tip: [number, number] = [cx + Math.cos(a) * 21, cy + Math.sin(a) * 21];
    const left: [number, number] = [cx + Math.cos(l) * 9, cy + Math.sin(l) * 9];
    const right: [number, number] = [cx + Math.cos(r) * 9, cy + Math.sin(r) * 9];
    return { tip, left, right };
  });
  const f = (q: [number, number]) => `${Math.round(q[0] * 10) / 10} ${Math.round(q[1] * 10) / 10}`;
  return (
    <Art w={48} h={54} {...p}>
      <path d={`M${cx} 0 V ${cy - 21}`} stroke="var(--wm-thread, #b9c8d8)" strokeWidth="1" />
      <circle cx={cx} cy={cy} r="24" fill="#ffd98a" opacity="0.12" />
      <circle cx={cx} cy={cy} r="14" fill="#ffd98a" opacity="0.22" />
      {points.map(({ tip, left, right }, k) => (
        <g key={k}>
          <path d={`M${cx} ${cy} L ${f(left)} L ${f(tip)} Z`} fill="#fbf4e4" />
          <path d={`M${cx} ${cy} L ${f(right)} L ${f(tip)} Z`} fill="#e8d7b4" />
          <path d={`M${cx} ${cy} L ${f(tip)}`} stroke="#d9c39a" strokeWidth="0.6" />
        </g>
      ))}
      {/* cut-outs letting the light through */}
      {points.map(({ tip }, k) => (
        <circle key={k} cx={cx + (tip[0] - cx) * 0.5} cy={cy + (tip[1] - cy) * 0.5} r="1.2" fill="#ffc65e" />
      ))}
      <Glow x={cx} y={cy} r={2.8} color="#fff1c6" halo="#ffc65e" />
    </Art>
  );
}

/** A frosted wreath on a gold velvet ribbon, with pinecones and white berries. */
export function Wreath(p: Placed) {
  const cx = 30;
  const cy = 48;
  const berries = Array.from({ length: 9 }, (_, k) => {
    const a = ((k * 40 + 10) * Math.PI) / 180;
    return [cx + Math.cos(a) * 21, cy + Math.sin(a) * 21];
  });
  return (
    <Art w={60} h={74} {...p}>
      <path d="M27 0 V 26 M33 0 V 26" stroke="#b8955c" strokeWidth="3" />
      <circle cx={cx} cy={cy} r="21" fill="none" stroke="#56705f" strokeWidth="11" />
      <circle cx={cx} cy={cy} r="21" fill="none" stroke="#6d8a77" strokeWidth="5" strokeDasharray="2 4" />
      <circle cx={cx} cy={cy} r="21" fill="none" stroke="#f6f9fc" strokeWidth="4" strokeDasharray="3 7" strokeLinecap="round" opacity="0.9" />
      {berries.map(([x, y], k) => (k % 3 === 1 ? <ellipse key={k} cx={x} cy={y} rx="2.6" ry="3.4" fill="#6b4a30" /> : <circle key={k} cx={x} cy={y} r="1.9" fill="#fbf9f4" />))}
      <path d="M30 28 C 22 19, 15 24, 17.6 29.4 C 20 34.6, 26 31.6, 30 28 Z" fill="#c09d63" />
      <path d="M30 28 C 38 19, 45 24, 42.4 29.4 C 40 34.6, 34 31.6, 30 28 Z" fill="#b28f56" />
      <path d="M29 29 L 24 40 L 27 39 L 28 42 L 31 30 Z M31 29 L 36 40 L 33 39 L 32 42 L 29 30 Z" fill="#a8844d" />
      <ellipse cx="30" cy="28.4" rx="2.8" ry="2.5" fill="#9c7944" />
    </Art>
  );
}

/** A pair of knit mittens hanging on a string. */
export function Mittens(p: Placed) {
  const mitten = (x: number, y: number, flip: boolean, key: string) => (
    <g key={key} transform={`translate(${x} ${y})${flip ? " translate(20 0) scale(-1 1)" : ""}`}>
      <path d="M2 8 H 18 V 22 C 18 29 14 32 10 32 C 5 32 2 28 2 22 Z" fill="#efe8dc" />
      <path d="M2.4 14 C -3 14 -3.6 21.4 0.6 23 L 3 21.6 Z" fill="#e6dccb" />
      <path d="M13 8 H 18 V 22 C 18 29 14 32 10 32 C 14 28 13 24 13 20 Z" fill="#3b2a1a" opacity="0.07" />
      <path d="M10 13 V 25 M6.6 15 L 13.4 23 M13.4 15 L 6.6 23" stroke="#c9d8ea" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M1 3 q 2 -3 4.5 -1 q 2.5 -3 4.5 -1 q 2.5 -3 4.5 -1 q 2.4 -2.4 4.5 0.6 V 9 q -2 2.6 -4.5 1 q -2.5 2.6 -4.5 1 q -2.5 2.6 -4.5 1 q -2.4 2.4 -4.5 -1 Z" fill="#6f4f36" />
      <path d="M3 3 q 2 -1.4 3.6 0 M9 2.4 q 2 -1.4 3.6 0 M14.6 2.6 q 2 -1.4 3.6 0" fill="none" stroke="#a07f60" strokeWidth="1" strokeLinecap="round" />
    </g>
  );
  return (
    <Art w={58} h={50} {...p}>
      <path d="M2 2 Q 29 18 56 2" fill="none" stroke="#8b6b4d" strokeWidth="1.2" />
      {mitten(6, 8, false, "l")}
      {mitten(32, 9, true, "r")}
    </Art>
  );
}

/** A white ceramic house with warm windows and snow on the roof. */
export function CeramicHouse(p: Placed & { kind?: "cottage" | "tall" | "chapel" }) {
  const kind = p.kind ?? "cottage";
  const win = (x: number, y: number, w = 5, h = 6, k = "") => (
    <g key={`${x}-${y}-${k}`}>
      <rect x={x - 2} y={y - 2} width={w + 4} height={h + 4} rx="2" fill="#ffc65e" opacity="0.22" />
      <rect x={x} y={y} width={w} height={h} rx="1" fill="#ffcf73" />
    </g>
  );
  if (kind === "tall") {
    return (
      <Art w={34} h={60} {...p}>
        <ellipse cx="17" cy="58.6" rx="15" ry="1.6" fill="#0b1626" opacity="0.14" />
        <rect x="5" y="20" width="24" height="38" fill="#f4efe7" />
        <rect x="21" y="20" width="8" height="38" fill="#5b4a36" opacity="0.07" />
        <path d="M2 22 L 17 4 L 32 22 Z" fill="#ece5da" />
        <path d="M2 22 L 17 4 L 20 8 L 7 22 Z" fill="#ffffff" />
        <rect x="23" y="7" width="4" height="9" fill="#ece5da" />
        {win(9, 26, 5, 6, "a")}
        {win(20, 26, 5, 6, "b")}
        {win(9, 37, 5, 6, "c")}
        {win(20, 37, 5, 6, "d")}
        <rect x="14" y="48" width="6" height="10" rx="3" fill="#ffcf73" />
      </Art>
    );
  }
  if (kind === "chapel") {
    return (
      <Art w={36} h={62} {...p}>
        <ellipse cx="18" cy="60.6" rx="16" ry="1.6" fill="#0b1626" opacity="0.14" />
        <rect x="4" y="34" width="28" height="26" fill="#f4efe7" />
        <rect x="24" y="34" width="8" height="26" fill="#5b4a36" opacity="0.07" />
        <path d="M1 36 L 18 22 L 35 36 Z" fill="#ece5da" />
        <rect x="13" y="12" width="10" height="16" fill="#f4efe7" />
        <path d="M11 13 L 18 1 L 25 13 Z" fill="#ffffff" />
        {win(16, 16, 4, 6, "t")}
        {win(8, 42, 5, 7, "a")}
        {win(23, 42, 5, 7, "b")}
        <path d="M15 60 V 51 a 3 3 0 0 1 6 0 V 60 Z" fill="#ffcf73" />
      </Art>
    );
  }
  return (
    <Art w={44} h={46} {...p}>
      <ellipse cx="22" cy="44.6" rx="20" ry="1.6" fill="#0b1626" opacity="0.14" />
      <rect x="5" y="20" width="34" height="24" fill="#f4efe7" />
      <rect x="30" y="20" width="9" height="24" fill="#5b4a36" opacity="0.07" />
      <path d="M1 22 L 22 4 L 43 22 Z" fill="#ece5da" />
      <path d="M1 22 L 22 4 L 25 7 L 6 22 Z" fill="#ffffff" />
      <rect x="31" y="6" width="5" height="10" fill="#ece5da" />
      {win(9, 26, 6, 6, "a")}
      {win(29, 26, 6, 6, "b")}
      <rect x="19" y="32" width="6" height="12" rx="3" fill="#ffcf73" />
    </Art>
  );
}

/** A matte black metal lantern with a candle inside. */
export function Lantern(p: Placed & { flicker?: boolean }) {
  const iron = "#2a2c30";
  return (
    <Art w={30} h={60} {...p}>
      <ellipse cx="15" cy="58.6" rx="13" ry="1.6" fill="#0b1626" opacity="0.16" />
      <path d="M15 1 a 5 5 0 0 1 5 5" fill="none" stroke={iron} strokeWidth="1.6" />
      <path d="M15 1 a 5 5 0 0 0 -5 5" fill="none" stroke={iron} strokeWidth="1.6" />
      <path d="M6 14 L 15 6 L 24 14 Z" fill={iron} />
      <rect x="4" y="14" width="22" height="3" rx="1" fill={iron} />
      <rect x="6" y="17" width="18" height="33" fill="#fff4dc" opacity="0.12" />
      <circle cx="15" cy="36" r="13" fill="#ffd28a" opacity="0.16" />
      <rect x="11.5" y="36" width="7" height="14" rx="1.2" fill="#f7f1e6" />
      <Flame x={15} y={30} flicker={p.flicker} />
      <path d="M6 17 V 50 M24 17 V 50 M15 17 V 24" stroke={iron} strokeWidth="1.4" />
      <path d="M8 19 L 9 46" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" opacity="0.35" />
      <rect x="4" y="50" width="22" height="4" rx="1" fill={iron} />
      <rect x="6" y="54" width="18" height="3.6" rx="1" fill={iron} />
    </Art>
  );
}

/** Gifts in kraft paper and white paper, tied with twine and a gold ribbon, with a snowflake tag. */
export function Gifts(p: Placed) {
  return (
    <Art w={64} h={52} {...p}>
      <ellipse cx="32" cy="50.6" rx="30" ry="1.8" fill="#0b1626" opacity="0.14" />
      {/* big kraft box */}
      <rect x="2" y="24" width="32" height="26" rx="1.5" fill="#c9a57a" />
      <rect x="24" y="24" width="10" height="26" fill="#3b2a12" opacity="0.1" />
      <path d="M18 24 V 50 M2 36 H 34" stroke="#f7f3ea" strokeWidth="1.8" />
      <path d="M18 24 C 11 16 6 20 9 24 M18 24 C 25 16 30 20 27 24" fill="none" stroke="#f7f3ea" strokeWidth="1.6" />
      <rect x="22" y="38" width="8" height="6" rx="1" fill="#fbf8f1" transform="rotate(-10 26 41)" />
      <path d="M26 39.4 V 43 M24.4 41.2 H 27.6" stroke="#9fb6e6" strokeWidth="0.8" transform="rotate(-10 26 41)" />
      {/* white box with a gold ribbon */}
      <rect x="34" y="30" width="26" height="20" rx="1.5" fill="#f6f2ea" />
      <rect x="53" y="30" width="7" height="20" fill="#5b4a36" opacity="0.08" />
      <path d="M46 30 V 50" stroke="#c09d63" strokeWidth="3.2" />
      <path d="M46 30 C 40 22 35 26 38.6 30.4 M46 30 C 52 22 57 26 53.4 30.4" fill="none" stroke="#c09d63" strokeWidth="2.4" />
      {/* small ice-blue box on top */}
      <rect x="8" y="10" width="18" height="14" rx="1.5" fill="#cfe0f2" />
      <rect x="21" y="10" width="5" height="14" fill="#14213a" opacity="0.08" />
      <path d="M17 10 V 24" stroke="#ffffff" strokeWidth="1.8" />
      <path d="M17 10 C 13 4 9.6 7 12 10.4 M17 10 C 21 4 24.4 7 22 10.4" fill="none" stroke="#ffffff" strokeWidth="1.6" />
    </Art>
  );
}

/** A white mug of cocoa with marshmallows and a little steam. */
export function CocoaMug(p: Placed) {
  return (
    <Art w={40} h={46} {...p}>
      <ellipse cx="18" cy="44.6" rx="16" ry="1.6" fill="#0b1626" opacity="0.14" />
      <g className="wm-steam">
        <path d="M12 12 C 9 8 15 6 12 1 M19 13 C 16 9 22 7 19 2 M26 12 C 23 8 29 6 26 1" fill="none" stroke="var(--wm-steam, #ffffff)" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
      </g>
      <path d="M30 22 C 39 21 39 34 29 33" fill="none" stroke="#f1ece3" strokeWidth="4" />
      <path d="M4 16 H 32 V 38 C 32 42 29 44 25 44 H 11 C 7 44 4 42 4 38 Z" fill="#f4efe7" />
      <path d="M24 16 H 32 V 38 C 32 42 29 44 25 44 H 20 C 24 42 24 39 24 36 Z" fill="#5b4a36" opacity="0.07" />
      <ellipse cx="18" cy="16" rx="14" ry="3.2" fill="#6b4a30" />
      <rect x="9" y="12.6" width="5" height="4.4" rx="1" fill="#ffffff" transform="rotate(-12 11.5 14.8)" />
      <rect x="16" y="12" width="5" height="4.4" rx="1" fill="#fbf8f1" transform="rotate(10 18.5 14.2)" />
      <rect x="22" y="13.4" width="4.4" height="4" rx="1" fill="#ffffff" />
      <path d="M11 27 V 33 M8.4 28.6 L 13.6 31.4 M13.6 28.6 L 8.4 31.4" stroke="#9fb6e6" strokeWidth="1" strokeLinecap="round" />
    </Art>
  );
}

/** A birch log with three small candles. */
export function BirchCandles(p: Placed & { flicker?: boolean }) {
  return (
    <Art w={60} h={42} {...p}>
      <ellipse cx="30" cy="40.6" rx="28" ry="1.6" fill="#0b1626" opacity="0.14" />
      <rect x="4" y="24" width="52" height="16" rx="8" fill="#efebe4" />
      <ellipse cx="52" cy="32" rx="5" ry="8" fill="#e2cfae" />
      <ellipse cx="52" cy="32" rx="2.6" ry="4.4" fill="none" stroke="#c9b28c" strokeWidth="0.8" />
      <path d="M10 28 h 5 M18 35 h 7 M28 27 h 4 M34 33 h 6 M42 28 h 3 M12 34 h 3" stroke="#3b3631" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="4" y="33" width="44" height="7" rx="3.5" fill="#5b4a36" opacity="0.06" />
      {[14, 28, 42].map((x) => (
        <g key={x}>
          <rect x={x - 4} y="17" width="8" height="8" rx="1.2" fill="#f7f3ec" />
          <ellipse cx={x} cy="17" rx="4" ry="1" fill="#fffdf8" />
          <Flame x={x} y={10} flicker={p.flicker} />
        </g>
      ))}
    </Art>
  );
}

/** A wooden sled with gifts and a little tree tied on. */
export function Sled(p: Placed) {
  const wood = "#a77b52";
  return (
    <Art w={80} h={50} {...p}>
      <ellipse cx="40" cy="48.4" rx="36" ry="1.8" fill="#0b1626" opacity="0.12" />
      <FrostedTree at={[46, 0, 22]} flicker={false} float={false} />
      <Gifts at={[10, 10, 40]} float={false} />
      {/* deck and runners */}
      <rect x="6" y="34" width="62" height="5" rx="2" fill={wood} />
      <path d="M12 36 V 44 M28 36 V 44 M46 36 V 44 M62 36 V 44" stroke="#8a6340" strokeWidth="2.4" />
      <path d="M2 45 H 66 C 74 45 77 40 74 35 C 72 32 68 33 69 36" fill="none" stroke="#7a5536" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M8 35.6 H 66" stroke="#c99a6c" strokeWidth="1" opacity="0.8" />
    </Art>
  );
}

/** A small snowy pine for the far landscape (colors follow the scene). */
export function SnowyPine(p: Placed) {
  return (
    <Art w={30} h={56} {...p}>
      <path d="M15 2 L 25 18 H 20 L 28 32 H 22 L 30 48 H 0 L 8 32 H 2 L 10 18 H 5 Z" fill="var(--wm-pine, #6f8d9f)" />
      <path d="M15 2 L 20 10 L 15 12 L 10 10 Z M5 18 L 10 18 L 15 21 L 20 18 L 25 18 L 21 21 L 15 23 L 9 21 Z M2 32 H 8 L 15 35 L 22 32 H 28 L 23 35.4 L 15 37 L 7 35.4 Z M0 48 L 6 45 L 15 47 L 24 45 L 30 48 Z" fill="var(--wm-dune-2, #ffffff)" opacity="0.95" />
      <rect x="13.4" y="48" width="3.2" height="6" fill="var(--wm-pine, #6f8d9f)" />
    </Art>
  );
}

/* ---------- Groups ---------- */

/** A soft mound of snow for groups to stand on. */
function Drift({ w, y }: { w: number; y: number }) {
  return (
    <g>
      <path d={`M0 ${y + 10} C ${w * 0.12} ${y - 4} ${w * 0.3} ${y - 2} ${w * 0.46} ${y + 2} S ${w * 0.8} ${y - 6} ${w} ${y + 4} V ${y + 30} H 0 Z`} fill="var(--wm-drift, #ffffff)" />
      <path d={`M0 ${y + 10} C ${w * 0.12} ${y - 4} ${w * 0.3} ${y - 2} ${w * 0.46} ${y + 2} S ${w * 0.8} ${y - 6} ${w} ${y + 4}`} fill="none" stroke="var(--wm-drift-edge, #c9d8e8)" strokeWidth="1.4" />
    </g>
  );
}

/** The frosted tree with the two ceramic snowmen in front of it, a candle in a glass and pinecones. */
export function TreeCorner({ className, style, flicker = true }: { className?: string; style?: CSSProperties; flicker?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 230" overflow="visible" className={className} style={style}>
      <FrostedTree at={[70, 6, 124]} flicker={flicker} />
      <GlassCandle at={[2, 168, 34]} flicker={flicker} />
      <Snowman at={[24, 120, 58]} flicker={flicker} />
      <Snowman at={[74, 156, 42]} bow flicker={flicker} />
      <Gifts at={[118, 186, 64]} />
      <Drift w={200} y={208} />
      <Pinecone at={[110, 206, 15]} tilt={70} />
      <Pinecone at={[134, 210, 12]} tilt={-40} />
    </svg>
  );
}

/** Gold reindeer, white pillar candles and the striped vase with berry branches (the console). */
export function ConsoleCorner({ className, style, flicker = true }: { className?: string; style?: CSSProperties; flicker?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 210 190" overflow="visible" className={className} style={style}>
      <BerryVase at={[150, 58, 52]} />
      <PillarCandle at={[104, 50, 30]} tall={60} flicker={flicker} />
      <PillarCandle at={[128, 86, 26]} tall={40} flicker={flicker} />
      <Reindeer at={[6, 96, 76]} />
      <Reindeer at={[70, 128, 46]} />
      <Lantern at={[180, 128, 26]} flicker={flicker} />
      <Drift w={210} y={170} />
      <Pinecone at={[40, 172, 14]} tilt={-60} />
      <Pinecone at={[186, 170, 13]} tilt={50} />
    </svg>
  );
}

/** Three stockings hanging on strings from the garland. */
export function StockingRow({ className, style }: { className?: string; style?: CSSProperties }) {
  const hang: [number, number, "cream" | "white"][] = [
    [4, 22, "cream"],
    [52, 40, "white"],
    [100, 28, "cream"],
  ];
  return (
    <svg aria-hidden="true" viewBox="0 0 146 150" overflow="visible" className={className} style={style}>
      {hang.map(([x, drop, tone], i) => (
        <g key={i} className="wm-sway" style={{ transformOrigin: `${x + 22}px 0px`, animationDelay: `${-i * 1.3}s` }}>
          <g className="wm-float" data-float="swing" style={{ transformOrigin: `${x + 22}px 0px`, transformBox: "view-box" }}>
            <path d={`M${x + 22} 0 V ${drop + 3}`} stroke="var(--wm-thread, #b9c8d8)" strokeWidth="1.2" />
            <Stocking at={[x, drop, 44]} tone={tone} float={false} />
          </g>
        </g>
      ))}
    </svg>
  );
}

/**
 * The little shelf above "Stay frosty." in the side menu: lit ceramic houses, a lantern, gifts and a
 * mug of cocoa on a ledge of snow (only where the menu is tall enough, globals.css `.wm-shelf`).
 */
export function NavShelf({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 224 78" overflow="visible" className={className}>
      <CeramicHouse at={[4, 10, 34]} kind="tall" />
      <CeramicHouse at={[34, 30, 44]} />
      <Lantern at={[84, 18, 28]} />
      <Gifts at={[116, 25, 58]} />
      <CocoaMug at={[180, 33, 36]} />
      <path d="M0 74 C 30 68 60 72 112 70 S 190 68 224 72 V 78 H 0 Z" fill="var(--wm-drift, #ffffff)" />
      <path d="M0 74 C 30 68 60 72 112 70 S 190 68 224 72" fill="none" stroke="var(--wm-drift-edge, #c9d8e8)" strokeWidth="1.2" />
    </svg>
  );
}
