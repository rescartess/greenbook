/**
 * The two Winter snowflakes as SVG path strings (owner request 5 Dec 2026, from the owner's photos).
 * One source for both the drawings (winter-art.tsx) and the falling snow (snow.tsx, through Path2D).
 *
 * - `day`: a fern-like crystal with six arms and three pairs of side branches, white with a soft
 *   periwinkle edge, like the big flakes in the owner's first photo (light mode).
 * - `night`: a twelve-armed crystal of thin glassy plates with ridges, like the macro photo the owner
 *   sent for night mode (six long arms, six short ones between them).
 *
 * All shapes are centered on 0,0 and fit inside a circle of radius `FLAKE_R`.
 */

export const FLAKE_R = 52;

type Pt = [number, number];

const fmt = (n: number) => Math.round(n * 100) / 100;

/** Turn a point on an arm that points straight up by `deg` degrees around the center. */
function turn([x, y]: Pt, deg: number): Pt {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

function line(points: Pt[], deg: number, close = false): string {
  return points.map((p, i) => {
    const [x, y] = turn(p, deg);
    return `${i === 0 ? "M" : "L"}${fmt(x)} ${fmt(y)}`;
  }).join(" ") + (close ? " Z" : "");
}

function hexagon(r: number, offset = 30): string {
  const pts: Pt[] = Array.from({ length: 6 }, (_, k) => turn([0, -r], offset + k * 60));
  return pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${fmt(x)} ${fmt(y)}`).join(" ") + " Z";
}

/** Day flake: the arms and branches (stroked), the tips (filled) and the center (stroked). */
export function dayFlake(): { arms: string; tips: string; core: string } {
  const arms: string[] = [];
  const tips: string[] = [];
  const branches: [number, number][] = [
    [13, 11],
    [23, 10],
    [32, 6.5],
  ];
  for (let k = 0; k < 6; k++) {
    const deg = k * 60;
    arms.push(line([[0, -6], [0, -44]], deg));
    for (const [d, len] of branches) {
      arms.push(line([[0, -d], [0.866 * len, -d - 0.5 * len]], deg));
      arms.push(line([[0, -d], [-0.866 * len, -d - 0.5 * len]], deg));
      // small twigs on the first, longest branches
      if (d === 13) {
        const bx = 0.866 * len * 0.55;
        const by = -d - 0.5 * len * 0.55;
        arms.push(line([[bx, by], [bx + 3.4, by - 2.4]], deg));
        arms.push(line([[-bx, by], [-bx - 3.4, by - 2.4]], deg));
      }
    }
    tips.push(line([[0, -43], [2.8, -46.5], [0, -50.5], [-2.8, -46.5]], deg, true));
  }
  return { arms: arms.join(" "), tips: tips.join(" "), core: `${hexagon(7)} ${hexagon(3.2)}` };
}

/** Night flake: glassy plates (filled) and their outlines and ridges (stroked). */
export function nightFlake(): { plates: string; ridges: string; core: string } {
  const plates: string[] = [];
  const ridges: string[] = [];
  for (let k = 0; k < 6; k++) {
    const deg = k * 60;
    // long arm: a thin plate that widens a little, with two small side plates
    plates.push(line([[-3, -6], [-3.8, -24], [-9.5, -29], [-3.6, -31], [-2.4, -46], [0, -49], [2.4, -46], [3.6, -31], [9.5, -29], [3.8, -24], [3, -6]], deg, true));
    ridges.push(line([[0, -6], [0, -46]], deg));
    for (const y of [-12, -18, -36, -42]) ridges.push(line([[-2.4, y + 1.8], [0, y], [2.4, y + 1.8]], deg));
    ridges.push(line([[-3.6, -25.5], [-8, -29]], deg));
    ridges.push(line([[3.6, -25.5], [8, -29]], deg));
    // short arm between the long ones
    const half = deg + 30;
    plates.push(line([[-1.8, -7], [-2.4, -28], [0, -33], [2.4, -28], [1.8, -7]], half, true));
    ridges.push(line([[0, -8], [0, -30]], half));
  }
  return { plates: plates.join(" "), ridges: ridges.join(" "), core: `${hexagon(8.5)} ${hexagon(4.2)}` };
}
