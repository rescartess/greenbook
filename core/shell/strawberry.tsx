"use client";

import { useEffect, useRef } from "react";
import { useDesign } from "@/core/design/theme";
import { GlassLens } from "./glass-lens";
import { paintStars } from "./stars";

/**
 * Strawberry's background (owner request 16 Dec 2026, with a photo for the day and one for the night: "give
 * vast sky and vast field impressions so dont make them look close ... minimalistic peaceful vibes, not too
 * much"): a field of pink flowers that runs to a low horizon with one thin path through it. By day a soft
 * blue sky with a few pink clouds that drift very slowly, at night the Milky Way. The pictures are our own,
 * made by code (scripts/strawberry-art/), never the photos. Both skies are in the page and CSS shows the one
 * that fits light or dark mode (`.sb-day`, `.sb-night`), so a hidden one is not downloaded. Mounted by Shell
 * and the login page; draws nothing in the other designs. Less motion: nothing moves.
 */
export function StrawberryScene() {
  const { design } = useDesign();
  if (design !== "strawberry") return null;
  return <Field />;
}

function Field() {
  const stars = useRef<HTMLCanvasElement>(null);
  useEffect(
    () => (stars.current ? paintStars(stars.current, { reach: 0.74, band: (x, y) => Math.exp(-(((y - (x * 0.95 - 0.05)) / 0.2) ** 2)) }) : undefined),
    [],
  );
  return (
    <>
      <div aria-hidden="true" className="sb-scene pointer-events-none fixed inset-0 overflow-hidden">
        <div className="sb-day absolute inset-0">
          <div className="sb-clouds" />
          <div className="sb-field" />
        </div>
        <div className="sb-night absolute inset-0">
          <div className="sb-milky" />
          <canvas ref={stars} className="absolute inset-0 h-full w-full" />
          <div className="sb-field" />
        </div>
      </div>
      <GlassLens />
    </>
  );
}
