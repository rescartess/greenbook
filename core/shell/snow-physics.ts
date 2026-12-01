/**
 * The snow pile at the bottom of the Winter design (owner request 30 Nov 2026: snow collects at the
 * bottom, you can push it to one side or the other, and clear it). Plain numbers, no browser: the
 * pile is a row of columns, each with a height in pixels. `snow.tsx` draws it and feeds it flakes
 * and pointer moves.
 */

/** Width of one pile column, in pixels. */
export const COLUMN = 3;
/** Steepest step allowed between two neighbouring columns before snow slides down (pixels). */
const REPOSE = 1.1;

export type Pile = { heights: Float32Array; max: number };

/** An empty pile `width` pixels wide that never grows taller than `max` pixels. */
export function makePile(width: number, max: number): Pile {
  return { heights: new Float32Array(Math.max(1, Math.ceil(width / COLUMN))), max };
}

/** A thin, uneven first layer, so the pile is there from the start. The same every time. */
export function dust(pile: Pile, average = 3): void {
  const h = pile.heights;
  for (let i = 0; i < h.length; i++) {
    const wave = Math.sin(i * 0.11) * 0.45 + Math.sin(i * 0.037 + 1.3) * 0.55;
    h[i] = Math.min(pile.max, Math.max(0, average * (1 + wave * 0.6)));
  }
}

/** The same pile spread over a new width (the window was resized), keeping its shape. */
export function resize(pile: Pile, width: number, max: number): Pile {
  const next = makePile(width, max);
  const from = pile.heights;
  for (let i = 0; i < next.heights.length; i++) {
    const j = Math.min(from.length - 1, Math.floor((i / next.heights.length) * from.length));
    next.heights[i] = Math.min(max, from[j] ?? 0);
  }
  return next;
}

/** Height of the pile under pixel `x` (0 outside the pile). */
export function heightAt(pile: Pile, x: number): number {
  const i = Math.floor(x / COLUMN);
  return i >= 0 && i < pile.heights.length ? pile.heights[i] : 0;
}

/**
 * A flake of `area` square pixels lands at pixel `x`. Its snow goes to the five columns around it.
 * Returns false (the flake melts) when the pile there is already full.
 */
export function deposit(pile: Pile, x: number, area: number): boolean {
  const h = pile.heights;
  const c = Math.floor(x / COLUMN);
  if (c < 0 || c >= h.length || h[c] >= pile.max) return false;
  const weights = [0.12, 0.22, 0.32, 0.22, 0.12];
  const add = area / COLUMN;
  for (let k = 0; k < 5; k++) {
    const i = c + k - 2;
    if (i >= 0 && i < h.length) h[i] = Math.min(pile.max, h[i] + add * weights[k]);
  }
  return true;
}

/** One settling step: snow on a step steeper than REPOSE slides half the excess to its neighbour. */
export function settle(pile: Pile): void {
  const h = pile.heights;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < h.length - 1; i++) {
      const d = h[i] - h[i + 1];
      if (d > REPOSE) {
        const move = (d - REPOSE) * 0.25;
        h[i] -= move;
        h[i + 1] += move;
      } else if (d < -REPOSE) {
        const move = (-d - REPOSE) * 0.25;
        h[i + 1] -= move;
        h[i] += move;
      }
    }
  }
}

/**
 * The pointer swept along the pile from pixel `x` by `dx` pixels. Snow within `reach` pixels of the
 * pointer is shoved the same way, further the faster the sweep. Snow shoved past either edge leaves
 * the screen. Returns how much snow (in pile pixels) left the screen.
 */
export function sweep(pile: Pile, x: number, dx: number, reach = 26): number {
  const h = pile.heights;
  if (dx === 0) return 0;
  const strength = Math.min(0.9, Math.abs(dx) / 28);
  const throwBy = Math.round((dx * 1.6) / COLUMN) || Math.sign(dx);
  const from = Math.max(0, Math.floor((x - reach) / COLUMN));
  const to = Math.min(h.length - 1, Math.floor((x + reach) / COLUMN));
  const taken: number[] = [];
  for (let i = from; i <= to; i++) {
    const t = h[i] * strength;
    h[i] -= t;
    taken.push(t);
  }
  let lost = 0;
  taken.forEach((t, k) => {
    const target = from + k + throwBy;
    if (target < 0 || target >= h.length) lost += t;
    else {
      const room = pile.max - h[target];
      const put = Math.min(room, t);
      h[target] += put;
      lost += t - put;
    }
  });
  return lost;
}

/** One step of the whole pile being blown off both sides (the "clear" animation). */
export function blowAway(pile: Pile, share = 0.18): void {
  const h = pile.heights;
  for (let i = 0; i < h.length; i++) h[i] = Math.max(0, h[i] * (1 - share) - 0.15);
}

/** Total snow in the pile (sum of column heights). */
export function total(pile: Pile): number {
  let s = 0;
  for (const v of pile.heights) s += v;
  return s;
}

/**
 * Notices a fast back-and-forth shake of the pointer over the pile: `turns` changes of direction
 * within `windowMs`. Feed it every horizontal move; it says true once per shake.
 */
export function makeShakeDetector(turns = 4, windowMs = 1200, minMove = 18) {
  let lastDir = 0;
  let run = 0;
  let times: number[] = [];
  return (dx: number, now: number): boolean => {
    run += dx;
    if (Math.abs(run) < minMove) return false;
    const dir = Math.sign(run);
    run = 0;
    if (dir !== lastDir && lastDir !== 0) times.push(now);
    lastDir = dir;
    times = times.filter((t) => now - t <= windowMs);
    if (times.length >= turns) {
      times = [];
      lastDir = 0;
      return true;
    }
    return false;
  };
}

/** Where the pile sits (`y`, top of the floor in pixels) and how fast it is falling (`v`, pixels a second). */
export type PileFall = { y: number; v: number };

/**
 * The floor under the pile moved to `floor` (on phones the browser's toolbar slides in and out while
 * scrolling, which moves the bottom of the screen). Like snow on a hand (owner request 1 Dec 2026):
 * when the floor rises, the pile rises with it at once; when the floor drops away, the pile is left
 * behind and falls after it, speeding up, until it lands on the floor again. `landed` is the speed it
 * landed with this step (0 if it didn't land).
 */
export function followFloor(pile: PileFall, floor: number, dt: number, gravity = 1200): PileFall & { landed: number } {
  if (floor <= pile.y) return { y: floor, v: 0, landed: 0 };
  const v = pile.v + gravity * dt;
  const y = pile.y + v * dt;
  if (y >= floor) return { y: floor, v: 0, landed: v };
  return { y, v, landed: 0 };
}
