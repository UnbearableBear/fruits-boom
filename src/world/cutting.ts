import {
  type Circle,
  type Point,
  chordLength,
  inCircle,
  smoothLine,
  toLocal,
} from "../lib/geometry.ts";
import { type Crossing, type Pointer, game } from "./state.ts";

/** What a finger can go through: a fruit, or a word of the title, whose letters are circles. */
interface Target {
  x: number;
  y: number;
  angle: number;
  radius: number;
  circles: Circle[];
  /** The finger is out this far from all the circles, in circle radii. */
  exit: number;
}

export type Segment = [ax: number, ay: number, bx: number, by: number];

/** A finger enters a target this far from its circles, in circle radii. */
const ENTRY = 1.08;

/** The longest part of a segment that is inside one of these circles. */
const lengthInside = (circles: Circle[], segment: Segment): number =>
  Math.max(...circles.map((c) => chordLength(c.x, c.y, c.r * ENTRY, ...segment)));

/**
 * Follows a finger from a to b through a target. The target is cut exactly along this path once the finger has really
 * crossed it, and lifts or leaves it: however long the cut is, it is never over before. A simple tap does nothing.
 */
export function followCut(
  pointer: Pointer,
  key: object,
  target: () => Target,
  [ax, ay, bx, by]: Segment,
  cut: Crossing["cut"],
): void {
  const { circles } = target();
  let crossing = pointer.crossings.find((c) => c.target === key);
  if (!crossing) {
    if (lengthInside(circles, [ax, ay, bx, by]) <= 0) return;
    const path: Point[] = [];
    let last = { px: ax, py: ay, ...target() };
    const follow = (px: number, py: number) => {
      const now = target();
      // As if the target had not moved: a fruit that flies past a still finger is cut too.
      const from: Point = [last.px + now.x - last.x, last.py + now.y - last.y];
      made.length += lengthInside(now.circles, [...from, px, py]);
      last = { px, py, ...now };
      path.push(toLocal(now, px, py));
      return now.circles.some((c) => inCircle(c, px, py, now.exit));
    };
    const needed = circles[0].r * 0.95;
    const made: Crossing = { target: key, path, length: 0, needed, moved: true, follow, cut };
    follow(ax, ay);
    crossing = made;
    pointer.crossings.push(crossing);
  }
  crossing.moved = true;
  if (!crossing.follow(bx, by)) endCrossing(pointer, crossing);
}

function endCrossing(pointer: Pointer, crossing: Crossing): void {
  pointer.crossings = pointer.crossings.filter((c) => c !== crossing);
  if (crossing.length >= crossing.needed) crossing.cut(smoothLine(crossing.path));
}

export function isBeingCut(key: object): boolean {
  return [...game.pointers.values()].some((p) => p.crossings.some((c) => c.target === key));
}

/** The cuts being made through this target, with the shape that they will have in the end. */
export function openCuts(key: object): Point[][] {
  const paths: Point[][] = [];
  for (const { crossings } of game.pointers.values())
    for (const { target, path } of crossings) if (target === key) paths.push(smoothLine(path));
  return paths;
}

/** The finger has lifted. */
export function endCuts(pointer: Pointer): void {
  for (const crossing of pointer.crossings) endCrossing(pointer, crossing);
}

/** Fruits also move under fingers that stay still, and leave them. */
export function updateCuts(): void {
  for (const pointer of game.pointers.values()) {
    for (const crossing of pointer.crossings) {
      if (crossing.moved) {
        crossing.moved = false;
        continue;
      }
      const { path } = crossing;
      const isInside = crossing.follow(pointer.x, pointer.y);
      const [last, now] = path.slice(-2);
      if (now && Math.hypot(now[0] - last[0], now[1] - last[1]) < 2) path.pop();
      if (!isInside) endCrossing(pointer, crossing);
    }
  }
}
