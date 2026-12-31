import { context2d, makeCanvas, polyline } from "../../lib/canvas.ts";
import { type Point, simplify } from "../../lib/geometry.ts";
import { type Fruit } from "../../world/fruits/fruits.ts";
import { type FruitName } from "../../world/fruits/shapes.ts";

/* The exact shape of a giant fruit, leaves and border included, as a path: cuts only count, and show, there. */

const GRID = 300;
const HALF = GRID / 2;
const THRESHOLD = 128;

/** Evens out a closed line: each point moves to the middle of its closest neighbors. */
function smooth(loop: Point[]): Point[] {
  const reach = 3;
  return loop.map((_, i) => {
    let x = 0;
    let y = 0;
    for (let k = -reach; k <= reach; k++) {
      const [px, py] = loop[(i + k + loop.length) % loop.length];
      x += px;
      y += py;
    }
    return [x / (reach * 2 + 1), y / (reach * 2 + 1)];
  });
}

/**
 * Follows the edge between inside and outside, from the four corners of each cell of the grid (marching squares).
 * The path is in fruit units, from the center of the fruit.
 */
function trace(fruit: Fruit): Path2D {
  const c = context2d(makeCanvas(GRID, GRID), { willReadFrequently: true });
  c.imageSmoothingQuality = "high";
  c.drawImage(fruit.whole, 0, 0, GRID, GRID);
  const { data } = c.getImageData(0, 0, GRID, GRID);
  const alpha = (x: number, y: number) => data[(y * GRID + x) * 4 + 3];
  const isInside = (x: number, y: number) => alpha(x, y) >= THRESHOLD;
  const points = new Map<string, Point>();
  const next = new Map<string, string>();
  /** The point of the edge between two neighbors, one inside and one outside. */
  const crossing = (ax: number, ay: number, bx: number, by: number): string => {
    const key = `${Math.min(ax, bx)},${Math.min(ay, by)},${ax === bx}`;
    const a = alpha(ax, ay);
    const t = (THRESHOLD - a) / (alpha(bx, by) - a);
    points.set(key, [ax + (bx - ax) * t + 0.5 - HALF, ay + (by - ay) * t + 0.5 - HALF]);
    return key;
  };
  for (let y = 0; y < GRID - 1; y++) {
    for (let x = 0; x < GRID - 1; x++) {
      const inside = isInside(x, y);
      // Most cells are not on the edge.
      if (
        inside === isInside(x + 1, y) &&
        inside === isInside(x, y + 1) &&
        inside === isInside(x + 1, y + 1)
      )
        continue;
      const corners = [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ].map(([cx, cy]) => ({ cx, cy, inside: isInside(cx, cy) }));
      // Going around the cell, an edge goes from where one enters the fruit to where one leaves it.
      let entries: string[] = [];
      const exits: string[] = [];
      corners.forEach((from, corner) => {
        const to = corners[(corner + 1) % 4];
        if (from.inside === to.inside) return;
        const key = crossing(from.cx, from.cy, to.cx, to.cy);
        if (to.inside) entries.push(key);
        else exits.push(key);
      });
      // With two of each, each exit goes with the entry just before it.
      if (entries.length === 2 && corners[0].inside) entries = [entries[1], entries[0]];
      exits.forEach((exit, n) => next.set(exit, entries[n]));
    }
  }
  const path = new Path2D();
  while (next.size) {
    const raw: Point[] = [];
    let [key] = next.keys();
    for (let to = next.get(key); to !== undefined; to = next.get(key)) {
      const point = points.get(key);
      if (point) raw.push(point);
      next.delete(key);
      key = to;
    }
    if (raw.length < 8) continue;
    const loop = smooth(raw);
    // In two halves: a closed line has no ends to simplify between.
    const half = loop.length >> 1;
    const outline = [...simplify(loop.slice(0, half), 0.15), ...simplify(loop.slice(half), 0.15)];
    path.moveTo(...outline[0]);
    polyline(path, outline.slice(1));
    path.closePath();
  }
  return path;
}

/** Fruits have the same shape at every size, so each one is traced only once. */
const paths = new Map<FruitName, Path2D>();

export function outlinePath(fruit: Fruit): Path2D {
  let path = paths.get(fruit.name);
  if (!path) paths.set(fruit.name, (path = trace(fruit)));
  return path;
}

const tester = context2d(makeCanvas(1, 1));

/** Length of the part of segment a-b that is on the fruit, leaves included. In fruit units, from its center. */
export function lengthInside(fruit: Fruit, [ax, ay]: Point, [bx, by]: Point): number {
  const path = outlinePath(fruit);
  const length = Math.hypot(bx - ax, by - ay);
  const steps = Math.ceil(length / 3);
  let inside = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    if (tester.isPointInPath(path, ax + (bx - ax) * t, ay + (by - ay) * t)) inside++;
  }
  return steps ? (length * inside) / steps : 0;
}
