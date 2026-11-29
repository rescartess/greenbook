// The journey's shape, shared by the page (Journey.tsx, HomePage.tsx) and the 3D engine. No three.js here.

/**
 * The camera's stops: `u` is the page's scroll position in stations, `side` where the next part of the page
 * comes from (-1 left, 1 right). Kept in step with the page's stations (Journey.tsx).
 */
export const PATH_STOPS: { u: number; side: number }[] = [
  { u: 1.25, side: 1 },
  { u: 3.0, side: -1 },
  { u: 4.85, side: 1 },
  { u: 5.95, side: -1 },
  { u: 7.1, side: 1 },
];
export const JOURNEY_END = 7.4;
