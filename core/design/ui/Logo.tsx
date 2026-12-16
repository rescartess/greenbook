import { cn } from "./cn";

const TILE =
  "M100 0C182 0 200 18 200 100C200 182 182 200 100 200C18 200 0 182 0 100C0 18 18 0 100 0Z";

/** The black hole that is the Q: our own render (scripts/logo-art), see-through around the ring. */
const BLACK_HOLE = "/logo/black-hole-q.webp";
/** "UANTUMTEST" as shapes (Outfit, light), so the logo never waits for a font. Made by scripts/logo-art/logo.py. */
const LETTERS =
  "M236.3 129Q228.5 129 222.4 125.5Q216.3 122 212.7 115.9Q209.2 109.8 209.2 102.1V58.4H219.2V101.9Q219.2 107.2 221.5 111.2Q223.7 115.1 227.6 117.2Q231.5 119.4 236.3 119.4Q241.2 119.4 245 117.2Q248.8 115.1 251 111.2Q253.2 107.2 253.2 102V58.4H263.3V102.2Q263.3 109.9 259.8 115.9Q256.3 122 250.2 125.5Q244.1 129 236.3 129ZM286.3 128 314.9 58.4H322L350.4 128H339.5L316.5 69.9H320.2L297 128ZM300 113V104.2H336.8V113ZM374.3 128V58.4H381.3L384.3 70V128ZM422.5 128 380 71.8 381.3 58.4 423.7 114.6ZM422.5 128 419.4 117.1V58.4H429.5V128ZM476.6 128V60.4H486.7V128ZM453.3 67.6V58.4H510V67.6ZM560.1 129Q552.3 129 546.2 125.5Q540.1 122 536.5 115.9Q533 109.8 533 102.1V58.4H543V101.9Q543 107.2 545.3 111.2Q547.5 115.1 551.4 117.2Q555.3 119.4 560.1 119.4Q565 119.4 568.8 117.2Q572.6 115.1 574.8 111.2Q577 107.2 577 102V58.4H587.1V102.2Q587.1 109.9 583.6 115.9Q580.1 122 574 125.5Q567.9 129 560.1 129ZM615.3 128V58.4H622.3L651.6 106.6H646.9L676.2 58.4H683.3V128H673.2V76L675.5 76.6L652.8 114H645.8L623 76.6L625.3 76V128ZM730.4 128V60.4H740.5V128ZM707.1 67.6V58.4H763.8V67.6ZM787.6 128V58.4H797.6V128ZM794.4 128V118.8H834V128ZM794.4 96.8V88H830.7V96.8ZM794.4 67.6V58.4H833.5V67.6ZM878.9 129Q870.7 129 864.9 126Q859.1 123 854.6 117.3L861.4 110.5Q864.6 114.9 868.8 117.3Q873 119.6 879.3 119.6Q885.4 119.6 889 117Q892.7 114.4 892.7 109.8Q892.7 106.1 890.9 103.8Q889 101.4 886 99.9Q883.1 98.4 879.5 97.2Q875.9 96 872.3 94.5Q868.7 93.1 865.7 90.9Q862.7 88.7 860.9 85.2Q859 81.7 859 76.4Q859 70.4 862 66.2Q864.9 61.9 869.9 59.7Q874.9 57.4 881.2 57.4Q888 57.4 893.4 60.1Q898.8 62.8 902.2 67L895.4 73.9Q892.3 70.3 888.9 68.5Q885.5 66.8 881 66.8Q875.5 66.8 872.3 69.1Q869.1 71.5 869.1 75.7Q869.1 79.1 870.9 81.2Q872.8 83.3 875.7 84.8Q878.7 86.2 882.3 87.4Q885.9 88.7 889.5 90.2Q893.1 91.7 896.1 94Q899.1 96.3 900.9 100Q902.8 103.6 902.8 109.2Q902.8 118.4 896.3 123.7Q889.9 129 878.9 129ZM946.2 128V60.4H956.3V128ZM922.9 67.6V58.4H979.6V67.6Z";
const PLATE = { width: 1028, height: 186 };

type MarkProps = {
  size?: number;
  className?: string;
};

/**
 * The QuantumTest logo (owner's choice, 16 Dec 2026): a black rectangle, the dark of space, with a tilted
 * black hole as the Q and the other letters in white. The same in every design.
 * `bare` leaves the black out, for places that are already black (the home page).
 */
export function LogoPlate({ height, bare = false, className }: { height?: number; bare?: boolean; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${PLATE.width} ${PLATE.height}`}
      width={height ? Math.round((height * PLATE.width) / PLATE.height) : undefined}
      height={height}
      role="img"
      aria-label="QuantumTest"
      className={cn("shrink-0", className)}
    >
      {bare ? null : <rect width={PLATE.width} height={PLATE.height} fill="#000000" />}
      <image href={BLACK_HOLE} x="19.2" y="-8.8" width="216.2" height="216.2" />
      <path d={LETTERS} fill="#FFFFFF" />
    </svg>
  );
}

/**
 * The Q alone on a black square, for narrow places. Strawberry keeps its strawberry (owner, 16 Dec 2026:
 * "keep all the other fruit icons same"), and in Winter the logo wears a Santa hat.
 */
export function LogoMark({ size = 32, className }: MarkProps) {
  return (
    <>
      <span className={cn("rp-hide relative inline-flex shrink-0", className)}>
        <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="shrink-0">
          <rect width="100" height="100" fill="#000000" />
          <image href={BLACK_HOLE} x="-5.7" y="-6.2" width="112" height="112" />
        </svg>
        <span className="wm-only">
          <SantaHat size={size} />
        </span>
      </span>
      <StrawberryMark size={size} className={cn("rp-only", className)} />
    </>
  );
}

function StrawberryMark({ size = 32, className }: MarkProps) {
  const small = size <= 24;
  const seeds = small
    ? [[82, 104], [118, 104], [100, 132], [84, 150], [116, 150]]
    : [[74, 100], [100, 94], [126, 100], [86, 124], [114, 124], [72, 146], [100, 148], [128, 146], [88, 170], [112, 170]];
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true" className={cn("shrink-0", className)}>
      <path d={TILE} fill="#FFE4EC" />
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

/** "QuantumTest" in plain letters, next to the strawberry (see `.fp-word-*` in app/globals.css). */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("fp-wordmark font-black tracking-tight", className)}>
      <span className="fp-word-1">Quantum</span>
      <span className="fp-word-2">Test</span>
    </span>
  );
}

/** The full logo. `size` is the size of the old tile: the black rectangle is a little taller. */
export function Logo({ size = 30, className, wordmarkClassName }: MarkProps & { wordmarkClassName?: string }) {
  return (
    <>
      <span className={cn("rp-hide relative inline-flex shrink-0", className)}>
        <LogoPlate height={Math.round(size * 1.27)} />
        <span className="wm-only">
          <SantaHat size={size} />
        </span>
      </span>
      <span className={cn("rp-only inline-flex items-center gap-2.5", className)}>
        <StrawberryMark size={size} />
        <Wordmark className={cn("text-xl", wordmarkClassName)} />
      </span>
    </>
  );
}
