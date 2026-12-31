import type { Fruit, FruitName } from "./fruits.ts";
import { type Context, type Point, context2d, makeCanvas, simplify } from "./util.ts";

/* The exact inside of a giant fruit, leaves included, as a path: cuts are only drawn there. */

const GRID = 300;
const HALF = GRID / 2;
/** Width of the border of the fruit, in fruit units: cuts stop before it. */
const BORDER = 5.2;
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
function trace(c: Context): Path2D {
  const { data } = c.getImageData(0, 0, GRID, GRID);
  const pixels = Uint8Array.from({ length: GRID * GRID }, (_, i) => data[i * 4 + 3]);
  const alpha = (x: number, y: number) => pixels[y * GRID + x];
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
      const i = y * GRID + x;
      const inside = pixels[i] >= THRESHOLD;
      // Most cells are not on the edge.
      if (
        inside === pixels[i + 1] >= THRESHOLD &&
        inside === pixels[i + GRID] >= THRESHOLD &&
        inside === pixels[i + GRID + 1] >= THRESHOLD
      )
        continue;
      const corners = [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ].map(([cx, cy]) => ({ cx, cy, inside: alpha(cx, cy) >= THRESHOLD }));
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
    outline.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
  }
  return path;
}

/** Traces the whole fruit, erases its border along that line, then traces what is left. */
function withoutBorder(fruit: Fruit): Path2D {
  const c = context2d(makeCanvas(GRID, GRID), { willReadFrequently: true });
  c.imageSmoothingQuality = "high";
  c.drawImage(fruit.whole, 0, 0, GRID, GRID);
  const whole = trace(c);
  c.globalCompositeOperation = "destination-out";
  c.translate(HALF, HALF);
  c.lineWidth = BORDER * 2;
  c.lineJoin = "round";
  c.stroke(whole);
  return trace(c);
}

/** Fruits have the same shape at every size, so each one is traced only once. */
const paths = new Map<FruitName, Path2D>();

export function insidePath(fruit: Fruit): Path2D {
  let path = paths.get(fruit.name);
  if (!path) paths.set(fruit.name, (path = withoutBorder(fruit)));
  return path;
}
