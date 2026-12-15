import { cn } from "./cn";

const TILE =
  "M100 0 C 182 0 200 18 200 100 C 200 182 182 200 100 200 C 18 200 0 182 0 100 C 0 18 18 0 100 0 Z";

type MarkProps = {
  size?: number;
  /** "tile": solid tile (default). "onBrand": translucent tile for colored backgrounds. */
  variant?: "tile" | "onBrand";
  className?: string;
};

/**
 * The QuantumTest mark: a "Q" ring with a short tail and a small particle in orbit.
 * Its colors follow the design (`--fp-mark-*` in app/globals.css); the Strawberry design shows a
 * strawberry instead, and in Winter the mark wears a Santa hat.
 */
export function LogoMark({ size = 32, variant = "tile", className }: MarkProps) {
  return (
    <>
      <span className={cn("rp-hide relative inline-flex shrink-0", className)}>
        <QuantumMark size={size} variant={variant} />
        {variant === "tile" ? (
          <span className="wm-only">
            <SantaHat size={size} />
          </span>
        ) : null}
      </span>
      <StrawberryMark size={size} variant={variant} className={cn("rp-only", className)} />
    </>
  );
}

function QuantumMark({ size = 32, variant = "tile", className }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true" className={cn("shrink-0", className)}>
      <path d={TILE} fill={variant === "tile" ? "var(--fp-mark-bg, #2E46B8)" : "#FFFFFF"} fillOpacity={variant === "tile" ? 1 : 0.18} />
      <g stroke="var(--fp-mark-fg, #FFFFFF)" strokeWidth="24" strokeLinecap="round" fill="none">
        {/* ring */}
        <circle cx="94" cy="96" r="44" />
        {/* tail */}
        <path d="M106 126 Q 128 150 156 144" />
      </g>
      {/* particle */}
      <circle cx="154" cy="50" r="13" fill="var(--fp-mark-dot, #F5C542)" />
    </svg>
  );
}

function StrawberryMark({ size = 32, variant = "tile", className }: MarkProps) {
  const small = size <= 24;
  const seeds = small
    ? [[82, 104], [118, 104], [100, 132], [84, 150], [116, 150]]
    : [[74, 100], [100, 94], [126, 100], [86, 124], [114, 124], [72, 146], [100, 148], [128, 146], [88, 170], [112, 170]];
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true" className={cn("shrink-0", className)}>
      <path d={TILE} fill={variant === "tile" ? "#FFE4EC" : "#FFFFFF"} fillOpacity={variant === "tile" ? 1 : 0.2} />
      {/* berry */}
      <path d="M100 66 C 156 56 182 98 166 138 C 152 172 116 192 100 196 C 84 192 48 172 34 138 C 18 98 44 56 100 66 Z" fill="#E11D48" />
      <path d="M62 84 C 72 74 86 70 98 72" stroke="#FF8FAB" strokeWidth="9" strokeLinecap="round" fill="none" />
      {/* seeds */}
      <g fill="#FFE9A8">
        {seeds.map(([x, y]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={small ? 5 : 3.6} ry={small ? 7 : 5.4} />
        ))}
      </g>
      {/* leaves and stem */}
      <path d="M100 74 L 58 50 L 84 56 L 70 24 L 100 46 L 130 24 L 116 56 L 142 50 Z" fill="#2ECC71" stroke="#1F9E55" strokeWidth="4" strokeLinejoin="round" />
      <path d="M100 46 C 100 34 104 24 112 16" stroke="#1F9E55" strokeWidth="8" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Winter (16 Dec 2026): the mark wears a small Santa hat, hung over its top left corner. */
function SantaHat({ size }: { size: number }) {
  return (
    <svg width={size * 0.86} height={size * 0.72} viewBox="0 0 172 144" aria-hidden="true" className="pointer-events-none absolute" style={{ left: -size * 0.27, top: -size * 0.43 }}>
      <g transform="rotate(-17 86 90)">
        <path d="M42 104 C40 58 66 20 108 18 C136 17 154 34 159 62 C146 52 136 52 131 60 C140 74 143 88 143 104 Z" fill="#c4283a" />
        <path d="M96 30 C74 44 62 70 62 104 H42 C40 58 66 20 108 18 C104 22 100 26 96 30 Z" fill="#e24a56" />
        <path d="M131 60 C140 74 143 88 143 104 H118 C122 84 124 70 112 50 C120 48 127 52 131 60 Z" fill="#8c1526" />
        <rect x="28" y="94" width="130" height="34" rx="17" fill="#f6fbfd" />
        <path d="M34 114 C60 126 126 126 152 114 C150 123 146 128 141 128 H45 C39 128 35 122 34 114 Z" fill="#c4dae4" />
        <circle cx="158" cy="68" r="15" fill="#f6fbfd" />
        <path d="M147 78 C153 84 166 84 171 75 C169 82 163 83 158 83 C153 83 149 81 147 78 Z" fill="#c4dae4" />
      </g>
    </svg>
  );
}

/** "QuantumTest", colored by the design (see `.fp-word-*` in app/globals.css). */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("fp-wordmark font-black tracking-tight", className)}>
      <span className="fp-word-1">Quantum</span>
      <span className="fp-word-2">Test</span>
    </span>
  );
}

/** Mark + wordmark. */
export function Logo({ size = 30, variant = "tile", className, wordmarkClassName }: MarkProps & { wordmarkClassName?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} variant={variant} />
      <Wordmark className={cn("text-xl", wordmarkClassName)} />
    </span>
  );
}
