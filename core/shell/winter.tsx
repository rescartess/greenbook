import type { CSSProperties } from "react";
import { cn } from "@/core/design/ui";
import { FloatOnTouch } from "./float-touch";
import { Snowfall } from "./snow";
import {
  Bauble,
  BerryVase,
  BirchCandles,
  Bells,
  CeramicHouse,
  CocoaMug,
  Gifts,
  Lantern,
  Mittens,
  Sled,
  SnowyPine,
  StarLantern,
  Wreath,
  ConsoleCorner,
  FrostedTree,
  GlassCandle,
  Pinecone,
  PillarCandle,
  Reindeer,
  seeded,
  Snowflake,
  Snowman,
  Stocking,
  StockingRow,
  TreeCorner,
} from "./winter-art";

/**
 * Winter design, second look (owner request 5 Dec 2026, with five photos: "make the snowflakes like
 * the one in the photo ... use that design in the second one for the background ... remove the current
 * decorations and use decorations in my photos, even socks, organize them smartly").
 *
 * - Background (`WinterBackdrop`): the owner's second photo as a scene: a cloudy sky, soft far
 *   mountains, rolling snow dunes with sparkles. Light mode keeps that photo's blues; dark mode is the
 *   night photo's near-black and steel blue, with faint curling wisps.
 * - Snowflakes: real crystals (snowflake-shape.ts), the day one from the first photo, the night one
 *   from the macro photo. They fall (snow.tsx) and hang on threads from the garland (`HangingFlakes`).
 * - Decorations from the cozy photos (winter-art.tsx): a frosted garland with warm lights along the
 *   top, three knit stockings hanging at the top right, the frosted tree with the two ceramic snowmen
 *   at the bottom right, the gold reindeer with candles and the berry vase at the bottom left. They
 *   stand in the page margins only, so they never cover anything, and only where the margins are
 *   wide enough. Smaller pieces mark page titles (`WinterOrnament`), empty pages and the side menu.
 *
 * Everything carries `wm-only` (Winter only) and stops moving for people who ask for less motion
 * (globals.css, "Winter"). Decoration only: hidden from screen readers. Never on exam screens.
 */

export { Snowflake, Snowman, Stocking, FrostedTree, Reindeer, PillarCandle, GlassCandle, BerryVase, Pinecone, NavShelf } from "./winter-art";

/* ---------- Garland: frosted greenery with warm lights, repeated along the top ---------- */

const UNIT_W = 180;
const UNIT_H = 40;
const swag = (t: number): [number, number] => [UNIT_W * t, 5 * (1 - t) ** 2 + 60 * (1 - t) * t + 5 * t * t];
const svgUri = (body: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${UNIT_W}' height='${UNIT_H}' viewBox='0 0 ${UNIT_W} ${UNIT_H}'>${body}</svg>`)}")`;
const r1 = (n: number) => Math.round(n * 10) / 10;

function greenery(): string {
  let needles = "";
  let frost = "";
  const steps = 22;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const [x, y] = swag(t);
    for (let k = 0; k < 7; k++) {
      const a = ((seeded(s * 7 + k, 3) * 360) * Math.PI) / 180;
      const len = 5 + seeded(s * 7 + k, 4) * 4;
      const color = k % 2 ? "#4d6a58" : "#6f8b78";
      needles += `<path d='M${r1(x)} ${r1(y)} L${r1(x + Math.cos(a) * len)} ${r1(y + Math.sin(a) * len * 0.7)}' stroke='${color}' stroke-width='1.6' stroke-linecap='round'/>`;
    }
    frost += `<ellipse cx='${r1(x + (seeded(s, 5) * 6 - 3))}' cy='${r1(y - 2.4)}' rx='${r1(2.2 + seeded(s, 6) * 2)}' ry='1.4' fill='#f6f9fc' opacity='0.92'/>`;
  }
  // small pinecones here and there
  const cones = [0.24, 0.76]
    .map((t) => {
      const [x, y] = swag(t);
      return `<ellipse cx='${r1(x)}' cy='${r1(y + 5)}' rx='2.4' ry='3.4' fill='#6b4a30'/><circle cx='${r1(x)}' cy='${r1(y + 2.4)}' r='1' fill='#f6f9fc'/>`;
    })
    .join("");
  return needles + frost + cones;
}

function lights(ts: number[]): string {
  return ts
    .map((t) => {
      const [x, y] = swag(t);
      const cy = r1(y + 5.5);
      return `<circle cx='${r1(x)}' cy='${cy}' r='7' fill='#ffd98a' opacity='0.16'/><circle cx='${r1(x)}' cy='${cy}' r='4' fill='#ffd98a' opacity='0.32'/><circle cx='${r1(x)}' cy='${cy}' r='2.2' fill='#fff4d2'/>`;
    })
    .join("");
}

const GARLAND = svgUri(greenery());
const LIGHTS_A = svgUri(lights([0.1, 0.5, 0.9]));
const LIGHTS_B = svgUri(lights([0.3, 0.7]));

/** The frosted garland along the very top, with warm white lights that glow in turns. */
export function Garland({ className }: { className?: string }) {
  const layer = (image: string, extra?: string, style?: CSSProperties) => (
    <span className={cn("absolute inset-0", extra)} style={{ backgroundImage: image, backgroundRepeat: "repeat-x", backgroundPosition: "center top", backgroundSize: `${UNIT_W}px ${UNIT_H}px`, ...style }} />
  );
  return (
    <div aria-hidden="true" className={cn("wm-only pointer-events-none fixed inset-x-0 top-0 z-40 h-10", className)}>
      {layer(GARLAND, "wm-garland")}
      {layer(LIGHTS_A, "wm-twinkle")}
      {layer(LIGHTS_B, "wm-twinkle", { animationDelay: "-1.2s" })}
    </div>
  );
}

/* ---------- Things hanging on threads from the garland ---------- */

type Hung = "flake" | "bauble-ice" | "bauble-white" | "bauble-gold" | "bells" | "star" | "mittens" | "wreath";
type Hang = { pos: CSSProperties; drop: number; size: number; delay: number; item?: Hung; className?: string };

function HungItem({ item, size }: { item: Hung; size: number }) {
  const off = { float: false as const };
  switch (item) {
    case "bauble-ice":
      return <Bauble size={size} tone="ice" {...off} />;
    case "bauble-white":
      return <Bauble size={size} tone="white" {...off} />;
    case "bauble-gold":
      return <Bauble size={size} tone="gold" {...off} />;
    case "bells":
      return <Bells size={size} {...off} />;
    case "star":
      return <StarLantern size={size} {...off} />;
    case "mittens":
      return <Mittens size={size} {...off} />;
    case "wreath":
      return <Wreath size={size} {...off} />;
    default:
      return <Snowflake size={size} style={{ marginTop: -size * 0.08 }} />;
  }
}

const HANG_APP: Hang[] = [
  // in the gap between the side menu and the cards
  { pos: { left: "calc(var(--wm-wall) + 10px)" }, drop: 60, size: 24, delay: 0 },
  { pos: { left: "calc(var(--wm-wall) + 9px)" }, drop: 150, size: 30, delay: 2.1, item: "bauble-ice" },
  { pos: { left: "calc(var(--wm-wall) + 14px)" }, drop: 262, size: 14, delay: 3.6 },
  // in the gap at the right edge (the stockings take over on very wide screens)
  { pos: { right: "9px" }, drop: 120, size: 28, delay: 1.2, item: "bells", className: "min-[1840px]:hidden" },
  { pos: { right: "8px" }, drop: 196, size: 30, delay: 3.4, item: "star", className: "min-[1840px]:hidden" },
  { pos: { right: "14px" }, drop: 320, size: 16, delay: 0.6, className: "min-[1840px]:hidden" },
];

const HANG_ROOMY: Hang[] = [
  { pos: { left: "4%" }, drop: 120, size: 34, delay: 0 },
  { pos: { left: "9.5%" }, drop: 104, size: 46, delay: 1.1, item: "star" },
  { pos: { left: "15%" }, drop: 190, size: 34, delay: 1.6, item: "bauble-gold" },
  { pos: { left: "21%" }, drop: 92, size: 20, delay: 3 },
  { pos: { left: "27%" }, drop: 118, size: 44, delay: 2.2, item: "mittens", className: "hidden lg:block" },
  { pos: { right: "27%" }, drop: 120, size: 34, delay: 0.8, item: "bauble-ice", className: "hidden lg:block" },
  { pos: { right: "20%" }, drop: 230, size: 30, delay: 2.4, className: "hidden lg:block" },
  { pos: { right: "15%" }, drop: 150, size: 44, delay: 1.4, item: "bells", className: "hidden lg:block" },
];

/** Hero of the home page: flakes, a star lantern and baubles on threads in the dark. */
const HANG_HERO: Hang[] = [
  { pos: { left: "6%" }, drop: 170, size: 40, delay: 0 },
  { pos: { left: "15%" }, drop: 90, size: 52, delay: 1.4, item: "star" },
  { pos: { left: "31%" }, drop: 230, size: 28, delay: 2.6 },
  { pos: { right: "34%" }, drop: 120, size: 30, delay: 0.7, item: "bauble-white" },
  { pos: { right: "18%" }, drop: 260, size: 46, delay: 3.1 },
  { pos: { right: "6%" }, drop: 140, size: 34, delay: 1.9, item: "bauble-ice" },
];

export function HangingFlakes({ variant, className }: { variant: "app" | "roomy" | "hero"; className?: string }) {
  const list = variant === "app" ? HANG_APP : variant === "roomy" ? HANG_ROOMY : HANG_HERO;
  return (
    <div aria-hidden="true" className={cn("wm-only pointer-events-none overflow-hidden", variant === "hero" ? "absolute inset-0" : "fixed inset-0", className)}>
      {list.map((h, i) => (
        <span key={i} className={cn("wm-sway absolute top-0", h.className)} style={{ ...h.pos, animationDelay: `${-h.delay}s` }}>
          <span className="wm-float flex flex-col items-center" data-float="swing">
            <span className="block w-px" style={{ height: h.drop, background: "var(--wm-thread)" }} />
            <HungItem item={h.item ?? "flake"} size={h.size} />
          </span>
        </span>
      ))}
    </div>
  );
}

/* ---------- Background: sky, far mountains and snow dunes (the owner's second photo) ---------- */

const SPARKLES = Array.from({ length: 26 }, (_, k): [number, number, number] => [
  Math.round(seeded(k, 91) * 1440),
  Math.round(300 + seeded(k, 92) * 112),
  0.8 + seeded(k, 93) * 1.6,
]);
const star = (x: number, y: number, r: number) => `M${x} ${y - r * 2.4} L${x + r * 0.5} ${y - r * 0.5} L${x + r * 2.4} ${y} L${x + r * 0.5} ${y + r * 0.5} L${x} ${y + r * 2.4} L${x - r * 0.5} ${y + r * 0.5} L${x - r * 2.4} ${y} L${x - r * 0.5} ${y - r * 0.5} Z`;

export function WinterBackdrop() {
  return (
    <div aria-hidden="true" className="wm-only wm-backdrop pointer-events-none fixed inset-0 overflow-hidden">
      <div className="wm-sky absolute inset-0" />
      {/* the night photo's curling wisps, very faint, dark mode only */}
      <svg className="wm-night absolute inset-x-0 top-0 h-[70%] w-full" viewBox="0 0 1440 600" preserveAspectRatio="xMidYMid slice" fill="none" stroke="var(--wm-wisp)" strokeLinecap="round">
        <path d="M-40 120 C 180 60 300 220 520 150 S 860 40 1040 130 S 1320 240 1500 160" strokeWidth="1.2" />
        <path d="M-20 260 C 160 200 340 330 560 280 S 900 190 1120 280 S 1380 340 1480 300" strokeWidth="0.9" />
        <path d="M200 -20 C 260 80 180 160 300 240 S 420 380 360 460" strokeWidth="0.8" />
        <path d="M1180 -10 C 1120 100 1240 170 1160 260 S 1100 400 1200 470" strokeWidth="1" />
        <path d="M700 40 C 760 90 820 60 880 110" strokeWidth="0.7" />
      </svg>
      <svg className="absolute inset-x-0 bottom-0 h-[44vh] min-h-[220px] w-full" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice">
        {/* far mountains in the haze */}
        <path d="M0 238 Q 90 222 160 230 T 320 214 Q 400 206 470 222 T 640 204 Q 700 192 760 184 Q 800 190 860 206 T 1040 202 Q 1140 214 1240 200 T 1440 210 V 420 H 0 Z" fill="var(--wm-mount-2)" />
        <path d="M520 262 Q 580 252 610 236 Q 626 218 640 222 Q 652 236 690 248 Q 760 262 840 268 Z" fill="var(--wm-mount-1)" />
        <path d="M0 262 Q 120 248 260 258 T 520 252 Q 640 262 760 254 T 1040 250 Q 1200 262 1440 246 V 420 H 0 Z" fill="var(--wm-mount-1)" opacity="0.7" />
        {/* dunes, back to front */}
        <path d="M0 286 C 200 254 380 304 600 280 S 1000 252 1200 284 S 1390 272 1440 266 V 420 H 0 Z" fill="var(--wm-dune-shade)" />
        <path d="M0 296 C 200 264 380 314 600 290 S 1000 262 1200 294 S 1390 282 1440 276" fill="none" stroke="var(--wm-dune-1)" strokeWidth="18" opacity="0.5" />
        <path d="M0 324 C 240 290 420 340 700 310 S 1180 298 1440 316 V 420 H 0 Z" fill="var(--wm-dune-1)" />
        <path d="M0 324 C 240 290 420 340 700 310 S 1180 298 1440 316" fill="none" stroke="var(--wm-dune-crest)" strokeWidth="2" />
        <path d="M0 376 C 300 346 520 388 820 362 S 1260 352 1440 368 V 420 H 0 Z" fill="var(--wm-dune-2)" />
        <path d="M0 376 C 300 346 520 388 820 362 S 1260 352 1440 368" fill="none" stroke="var(--wm-dune-crest)" strokeWidth="2" />
        <path d="M60 360 C 180 352 280 372 420 368 M900 352 C 1040 344 1160 360 1320 356" fill="none" stroke="var(--wm-dune-shade)" strokeWidth="6" opacity="0.45" strokeLinecap="round" />
        {/* far pines and a lit house on the back dunes; they float too, where nothing covers them */}
        <SnowyPine at={[96, 238, 26]} float="behind" />
        <SnowyPine at={[124, 250, 18]} float="behind" />
        <SnowyPine at={[1188, 232, 28]} float="behind" />
        <SnowyPine at={[1222, 244, 20]} float="behind" />
        <CeramicHouse at={[1248, 250, 34]} float="behind" />
        <SnowyPine at={[1290, 246, 22]} float="behind" />
        {/* on the near dunes: a snowman with a lantern, and a sled with gifts */}
        <Snowman at={[318, 300, 34]} bow float="behind" />
        <Lantern at={[356, 324, 16]} float="behind" />
        <Sled at={[930, 330, 76]} float="behind" />
        {SPARKLES.map(([x, y, r], k) => (
          <path key={k} d={star(x, y, r)} fill="var(--wm-sparkle)" className={k % 4 === 0 ? "wm-twinkle" : undefined} style={k % 4 === 0 ? { animationDelay: `${-k * 0.4}s` } : undefined} opacity="0.85" />
        ))}
      </svg>
    </div>
  );
}

/* ---------- Where the decorations stand ---------- */

/**
 * Stockings at the top right, the tree with the snowmen at the bottom right, the reindeer and candles
 * at the bottom left. `app`: inside the logged-in frame, only when the margins beside the 1280 px
 * column are wide enough (1840 px and up). `roomy`: pages with wide margins (login).
 */
export function WinterCorners({ variant }: { variant: "app" | "roomy" }) {
  const app = variant === "app";
  return (
    <div aria-hidden="true" className={cn("wm-only wm-corners pointer-events-none fixed inset-0 overflow-hidden", app ? "wm-corners-app" : "wm-corners-roomy")}>
      <StockingRow className="wm-corner-stockings absolute top-0" />
      <ConsoleCorner className="wm-corner-left absolute bottom-0" />
      <TreeCorner className="wm-corner-right absolute bottom-0" />
    </div>
  );
}

/** Everything a Winter page frame needs: the scene behind, snow, hanging flakes, garland, decorations. */
export function WinterScene({ roomy = false, home = false }: { roomy?: boolean; home?: boolean }) {
  return (
    <div className={cn("wm-only contents", roomy || home ? "wm-roomy" : "wm-app")}>
      <WinterBackdrop />
      {home ? null : <HangingFlakes variant={roomy ? "roomy" : "app"} className={roomy ? "hidden sm:block" : "hidden nav:block"} />}
      {home ? null : <WinterCorners variant={roomy ? "roomy" : "app"} />}
      <Snowfall />
      <Garland />
      <FloatOnTouch />
    </div>
  );
}

/* ---------- Home page: the cozy row along the bottom of the closing banner ---------- */

/** Candles, reindeer, the berry vase, the frosted tree with the snowmen and pinecones on snow. */
export function Hearth({ className, style }: { className?: string; style?: CSSProperties }) {
  const ground = 166;
  return (
    <svg aria-hidden="true" viewBox="0 0 1400 180" preserveAspectRatio="xMidYMax meet" overflow="visible" className={cn("wm-only block w-full", className)} style={style}>
      <Lantern at={[20, ground - 60, 30]} />
      <Reindeer at={[64, ground - 94, 80]} />
      <Reindeer at={[146, ground - 60, 50]} />
      <PillarCandle at={[210, ground - 118, 30]} tall={62} />
      <PillarCandle at={[244, ground - 98, 26]} tall={46} />
      <BerryVase at={[276, ground - 120, 54]} />
      <BirchCandles at={[340, ground - 28, 64]} />
      <CeramicHouse at={[430, ground - 60, 34]} kind="tall" />
      <CeramicHouse at={[462, ground - 44, 44]} />
      <CeramicHouse at={[504, ground - 62, 36]} kind="chapel" />
      <Snowman at={[566, ground - 90, 54]} />
      <FrostedTree at={[640, ground - 150, 92]} />
      <Gifts at={[700, ground - 40, 50]} />
      <Snowman at={[756, ground - 62, 38]} bow />
      <GlassCandle at={[806, ground - 40, 28]} />
      <CocoaMug at={[850, ground - 36, 32]} />
      <Reindeer at={[1000, ground - 76, 64]} flip />
      <PillarCandle at={[1086, ground - 108, 28]} tall={56} />
      <PillarCandle at={[1118, ground - 88, 24]} tall={40} />
      <BerryVase at={[1150, ground - 104, 46]} />
      <Gifts at={[1196, ground - 44, 54]} />
      <Snowman at={[1270, ground - 76, 46]} bow />
      <Snowman at={[1318, ground - 54, 32]} />
      <Lantern at={[1356, ground - 50, 24]} />
      <path d={`M0 ${ground + 4} C 160 ${ground - 6} 320 ${ground + 6} 520 ${ground} S 900 ${ground - 8} 1100 ${ground + 2} S 1330 ${ground - 4} 1400 ${ground} V 180 H 0 Z`} fill="#f4f8fb" />
      <path d={`M0 ${ground + 4} C 160 ${ground - 6} 320 ${ground + 6} 520 ${ground} S 900 ${ground - 8} 1100 ${ground + 2} S 1330 ${ground - 4} 1400 ${ground}`} fill="none" stroke="#c9d8e8" strokeWidth="1.6" />
      <Pinecone at={[470, ground - 10, 16]} tilt={-50} />
      <Pinecone at={[490, ground - 6, 12]} tilt={30} />
      <Pinecone at={[900, ground - 10, 15]} tilt={60} />
    </svg>
  );
}

/* ---------- Small pieces for page titles ---------- */

/** A small Winter piece for a page title, picked from its words (replaces the old emoji). */
export function WinterOrnament({ title, size = 34, className }: { title: string; size?: number; className?: string }) {
  const t = title.toLowerCase();
  const cls = cn("wm-only wm-art", className);
  if (t.includes("dashboard")) return <FrostedTree size={size} className={cls} />;
  if (t.includes("full test") || t.includes("test")) return <Stocking size={size} className={cls} />;
  if (t.includes("topic")) return <Snowman size={size} className={cls} />;
  if (t.includes("result") || t.includes("score")) return <Reindeer size={size} className={cls} />;
  if (t.includes("mistake")) return <PillarCandle size={size + 6} tall={20} className={cls} />;
  if (t.includes("profile")) return <Snowman size={size} bow className={cls} />;
  if (t.includes("shop")) return <Stocking size={size} tone="white" className={cls} />;
  if (t.includes("month")) return <Lantern size={size + 4} className={cls} />;
  if (t.includes("admin") || t.includes("student")) return <CeramicHouse size={size} className={cls} />;
  return <Snowflake size={size * 0.8} className={cls} />;
}
