import type { ReactNode } from "react";
import { cn } from "@/core/design/ui";

/**
 * Things bought in the shop and worn on a profile (owner request 4 Dec 2026): a photo frame, a name
 * tag and a profile background. Our own drawings in the spirit of the owner's samples; the colors
 * and motion live in app/globals.css ("Shop"). Shown on the dashboard profile, the public profile,
 * the leaderboard and the shop itself. An id this file doesn't know draws nothing, so a newer item
 * never breaks an older page.
 */
export type Worn = { frame: string | null; nameTag: string | null; background: string | null };

export const NOTHING_WORN: Worn = { frame: null, nameTag: null, background: null };

/** Reads the three fields the database sends with a profile or a leaderboard row. */
export function wornFrom(x: Record<string, unknown>): Worn {
  const id = (v: unknown) => (typeof v === "string" && v ? v : null);
  return { frame: id(x.frame), nameTag: id(x.nameTag), background: id(x.background) };
}

/**
 * A photo with its frame. `lite` is for small photos in a list: one clean ring that stays still.
 * The child is the round photo itself.
 */
export function FramedAvatar({ frame, lite = false, className, children }: { frame: string | null; lite?: boolean; className?: string; children: ReactNode }) {
  if (frame !== "aurora-ring") return <>{children}</>;
  return (
    <span className={cn("qt-frame", lite && "qt-frame-lite", className)}>
      {lite ? null : (
        <>
          <FlameLens />
          <span aria-hidden="true" className="qt-aurora qt-aurora-glow">
            <span />
          </span>
        </>
      )}
      <span aria-hidden="true" className="qt-aurora qt-aurora-flames">
        <span />
      </span>
      {lite ? null : (
        <span aria-hidden="true" className="qt-aurora qt-aurora-flames qt-aurora-flames-b">
          <span />
        </span>
      )}
      {children}
    </span>
  );
}

/** The wavy lens the flames are seen through (an SVG filter; the rings stand still, so it is drawn once). */
function FlameLens() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <filter id="qt-flame" x="-40%" y="-40%" width="180%" height="180%">
        <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="11" result="waves" />
        <feDisplacementMap in="SourceGraphic" in2="waves" scale="13" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

/** The name on its tag. `compact` is for list rows: one line, cut with "…". */
export function NameTag({ tag, compact = false, children }: { tag: string | null; compact?: boolean; children: ReactNode }) {
  if (tag !== "deep-blue") return <>{children}</>;
  return <span className={cn("qt-tag qt-tag-deepblue", compact && "qt-tag-compact")}>{children}</span>;
}

/** Class for a card that wears a background (it turns the card's words light), or nothing. */
export function backgroundClass(background: string | null): string | undefined {
  return background === "ember-hall" ? "qt-ember" : undefined;
}

/** The drawing behind a card that wears a background. Put it first inside the card. */
export function ProfileBackground({ background }: { background: string | null }) {
  return background === "ember-hall" ? <EmberHall /> : null;
}

/**
 * Five tall panels, the middle one tallest, with warm smoke glowing behind each. Drawn on a wide
 * 1200 by 300 sheet (the profile card on a laptop); on a phone the card is tall and the sheet is
 * cut at the sides, which leaves the middle panels.
 */
const PANELS = [
  { x: 150, top: 96, glowY: 250, delay: "-5s" },
  { x: 336, top: 58, glowY: 190, delay: "-2s" },
  { x: 522, top: 22, glowY: 140, delay: "0s" },
  { x: 708, top: 58, glowY: 200, delay: "-3.5s" },
  { x: 894, top: 96, glowY: 255, delay: "-1s" },
];

function EmberHall() {
  return (
    <svg aria-hidden="true" className="qt-ember-art" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="qt-ember-edge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--qt-ember-edge)", stopOpacity: 0.5 }} />
          <stop offset="0.6" style={{ stopColor: "var(--qt-ember-warm)", stopOpacity: 0.2 }} />
          <stop offset="1" style={{ stopColor: "var(--qt-ember-warm)", stopOpacity: 0 }} />
        </linearGradient>
        <radialGradient id="qt-ember-smoke">
          <stop offset="0" style={{ stopColor: "var(--qt-ember-hot)", stopOpacity: 0.42 }} />
          <stop offset="0.5" style={{ stopColor: "var(--qt-ember-warm)", stopOpacity: 0.2 }} />
          <stop offset="1" style={{ stopColor: "var(--qt-ember-warm)", stopOpacity: 0 }} />
        </radialGradient>
        <linearGradient id="qt-ember-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--qt-ember-dark)", stopOpacity: 0 }} />
          <stop offset="1" style={{ stopColor: "var(--qt-ember-dark)", stopOpacity: 0.9 }} />
        </linearGradient>
        <filter id="qt-ember-soft" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>
      {PANELS.map((p) => (
        <g key={p.x}>
          <ellipse className="qt-ember-glow" cx={p.x + 78} cy={p.glowY} rx="96" ry="70" fill="url(#qt-ember-smoke)" filter="url(#qt-ember-soft)" style={{ animationDelay: p.delay }} />
          <rect x={p.x} y={p.top} width="156" height="340" rx="16" fill="none" stroke="url(#qt-ember-edge)" strokeWidth="1.4" />
        </g>
      ))}
      <rect x="0" y="190" width="1200" height="110" fill="url(#qt-ember-floor)" />
    </svg>
  );
}

/** "Owner", next to the owner's name wherever it is shown. */
export function OwnerTag({ small = false, className }: { small?: boolean; className?: string }) {
  return (
    <span className={cn("qt-owner", small && "qt-owner-small", className)}>
      <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
        <path d="M3 18.5h18L22 8l-5.5 4L12 4.5 7.5 12 2 8z" />
      </svg>
      Owner
    </span>
  );
}
