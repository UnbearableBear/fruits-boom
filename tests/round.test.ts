import { describe, expect, it, vi } from "vite-plus/test";

import { chordLength, segmentDistance, simplify, smoothLine } from "../src/lib/geometry.ts";

// These modules draw on a canvas when loaded: give them a minimal page.
vi.stubGlobal("document", {
  querySelector: () => ({ getContext: () => ({}) }),
  createElement: () => ({ getContext: () => ({}) }),
});
const { makePlan } = await import("../src/features/round/round.ts");
const { fruitsPerRound, levelChange, rottenPerRound, scatter } =
  await import("../src/world/difficulty.ts");

describe("difficulty", () => {
  it.each([
    [40, 1],
    [39, 1],
    [38, 0],
    [30, 0],
    [29, -1],
    [20, -1],
    [19, -3],
  ])("changes after %i fruits out of 40 by %i", (score, change) => {
    expect(levelChange(score, 40)).toBe(change);
  });
});

describe("round", () => {
  it("has more fruits as it gets faster, with rotten and scattered ones after the green levels", () => {
    const levels = [0, 1, 2, 3, 4, 9];
    expect(levels.map((level) => fruitsPerRound(level))).toEqual([40, 44, 48, 52, 56, 76]);
    expect(levels.map((level) => rottenPerRound(level))).toEqual([0, 0, 0, 1, 2, 7]);
    expect([0, 2, 9].map((level) => scatter(level))).toEqual([0, 0, 1]);
    expect(scatter(6)).toBeGreaterThan(scatter(3));
  });
});

describe("round plan", () => {
  it.each([0, 2, 3, 5, 7, 9])("is complete and well formed at level %i", (level) => {
    for (let i = 0; i < 200; i++) {
      const plan = makePlan(level);
      expect(plan.reduce((sum, wave) => sum + wave.count, 0)).toBe(fruitsPerRound(level));
      expect(plan.filter((wave) => wave.type === "giant")).toHaveLength(1);
      expect(plan.reduce((sum, wave) => sum + wave.rotten, 0)).toBe(rottenPerRound(level));
      expect(plan.every((wave) => wave.count > 0)).toBe(true);
      expect(plan.at(-1)?.type).toBe("giant");
    }
  });
});

describe("geometry", () => {
  it("measures the part of a stroke inside a circle", () => {
    expect(chordLength(0, 0, 10, -20, 0, 20, 0)).toBeCloseTo(20);
    expect(chordLength(0, 0, 10, 0, 0, 20, 0)).toBeCloseTo(10);
    expect(chordLength(0, 0, 10, -20, 15, 20, 15)).toBe(0);
  });
  it("measures the distance to a segment", () => {
    expect(segmentDistance(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
    expect(segmentDistance(13, 4, 0, 0, 10, 0)).toBeCloseTo(5);
  });
  it("keeps corners and drops the rest", () => {
    const line = simplify([[0, 0], [10, 0.5], [20, 0], [20, 10], [20, 20]], 2); // prettier-ignore
    expect(line).toEqual([
      [0, 0],
      [20, 0],
      [20, 20],
    ]);
  });
});

it("smoothing a line keeps its ends and rounds its corners", () => {
  const line = smoothLine([
    [0, 0],
    [60, 0],
    [60, 60],
  ]);
  expect(line[0]).toEqual([0, 0]);
  expect(line[line.length - 1]).toEqual([60, 60]);
  const toCorner = Math.min(...line.map(([x, y]) => Math.hypot(x - 60, y)));
  expect(toCorner).toBeGreaterThan(1);
  expect(toCorner).toBeLessThan(8);
});
