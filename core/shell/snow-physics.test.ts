import { describe, expect, it } from "vitest";
import { blowAway, COLUMN, deposit, dust, heightAt, makePile, makeShakeDetector, resize, settle, sweep, total } from "./snow-physics";

describe("the snow pile", () => {
  it("grows where flakes land and never past its top", () => {
    const pile = makePile(300, 10);
    expect(deposit(pile, 150, 30)).toBe(true);
    expect(heightAt(pile, 150)).toBeGreaterThan(0);
    expect(heightAt(pile, 20)).toBe(0);
    for (let i = 0; i < 500; i++) deposit(pile, 150, 30);
    expect(Math.max(...pile.heights)).toBeLessThanOrEqual(10);
    expect(deposit(pile, 150, 30)).toBe(false);
    expect(deposit(pile, -5, 30)).toBe(false);
    expect(deposit(pile, 400, 30)).toBe(false);
  });

  it("settles into a mound instead of a spike, keeping all its snow", () => {
    const pile = makePile(300, 40);
    for (let i = 0; i < 40; i++) deposit(pile, 150, 30);
    const before = total(pile);
    const spike = Math.max(...pile.heights);
    for (let i = 0; i < 400; i++) settle(pile);
    expect(Math.max(...pile.heights)).toBeLessThan(spike);
    expect(total(pile)).toBeCloseTo(before, 3);
    for (let i = 0; i < pile.heights.length - 1; i++) expect(Math.abs(pile.heights[i] - pile.heights[i + 1])).toBeLessThan(1.6);
  });

  it("is shoved the way the pointer sweeps", () => {
    const pile = makePile(600, 30);
    for (let i = 0; i < 30; i++) deposit(pile, 300, 30);
    const centre = () => {
      let mass = 0;
      let moment = 0;
      pile.heights.forEach((h, i) => {
        mass += h;
        moment += h * i;
      });
      return (moment / mass) * COLUMN;
    };
    const start = centre();
    const before = total(pile);
    for (let x = 270; x < 330; x += 6) sweep(pile, x, 6);
    expect(centre()).toBeGreaterThan(start + 5);
    expect(total(pile)).toBeCloseTo(before, 3); // nothing left the screen
    const back = centre();
    for (let x = 340; x > 250; x -= 6) sweep(pile, x, -6);
    expect(centre()).toBeLessThan(back);
  });

  it("leaves the screen when shoved past an edge, so it can be cleared", () => {
    const pile = makePile(120, 30);
    dust(pile, 6);
    const start = total(pile);
    let gone = 0;
    for (let round = 0; round < 12; round++) for (let x = 0; x <= 120; x += 10) gone += sweep(pile, x, 40);
    expect(gone).toBeGreaterThan(start * 0.5);
    expect(total(pile)).toBeLessThan(start * 0.5);
  });

  it("blows away completely after a few steps", () => {
    const pile = makePile(300, 20);
    dust(pile, 8);
    for (let i = 0; i < 40; i++) blowAway(pile);
    expect(total(pile)).toBe(0);
  });

  it("keeps its shape when the window changes size", () => {
    const pile = makePile(300, 20);
    for (let i = 0; i < 20; i++) deposit(pile, 60, 30);
    const wider = resize(pile, 600, 20);
    expect(wider.heights.length).toBe(Math.ceil(600 / COLUMN));
    expect(heightAt(wider, 120)).toBeCloseTo(heightAt(pile, 60), 5);
    expect(heightAt(wider, 550)).toBe(0);
  });

  it("starts with a thin uneven layer that is the same every time", () => {
    const a = makePile(500, 20);
    const b = makePile(500, 20);
    dust(a, 3);
    dust(b, 3);
    expect(Array.from(a.heights)).toEqual(Array.from(b.heights));
    expect(Math.min(...a.heights)).toBeGreaterThanOrEqual(0);
    expect(total(a) / a.heights.length).toBeGreaterThan(2);
  });
});

describe("shaking the pointer over the pile", () => {
  it("is noticed after four quick changes of direction", () => {
    const shaken = makeShakeDetector();
    const moves = [30, -30, 30, -30, 30];
    const said = moves.map((dx, i) => shaken(dx, 1000 + i * 150));
    expect(said).toEqual([false, false, false, false, true]);
  });

  it("isn't noticed for slow or small moves", () => {
    const slow = makeShakeDetector();
    expect([30, -30, 30, -30, 30].map((dx, i) => slow(dx, i * 900)).some(Boolean)).toBe(false);
    const small = makeShakeDetector();
    expect([5, -5, 5, -5, 5, -5].map((dx, i) => small(dx, i * 50)).some(Boolean)).toBe(false);
  });
});
