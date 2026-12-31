import { clamp } from "./math.ts";

export type Point = [x: number, y: number];
export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** Is (px, py) in the circle, enlarged by `margin`? */
export function inCircle({ x, y, r }: Circle, px: number, py: number, margin = 1): boolean {
  return Math.hypot(px - x, py - y) < r * margin;
}

/** A point of the screen, seen from something that may be turned. In hundredths of its radius. */
export function toLocal(
  { x, y, angle, radius }: { x: number; y: number; angle: number; radius: number },
  px: number,
  py: number,
): Point {
  const cos = (Math.cos(angle) * 100) / radius;
  const sin = (Math.sin(angle) * 100) / radius;
  return [(px - x) * cos + (py - y) * sin, (py - y) * cos - (px - x) * sin];
}

/** Distance from a point to the segment a-b. */
export function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const t = length2 ? clamp(((px - ax) * dx + (py - ay) * dy) / length2, 0, 1) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Length of the part of segment a-b that lies inside a circle. */
export function chordLength(
  cx: number,
  cy: number,
  radius: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy);
  if (!length) return 0;
  const ux = dx / length;
  const uy = dy / length;
  const t = (cx - ax) * ux + (cy - ay) * uy;
  const distance = Math.hypot(ax + ux * t - cx, ay + uy * t - cy);
  if (distance >= radius) return 0;
  const half = Math.sqrt(radius * radius - distance * distance);
  return Math.max(0, Math.min(length, t + half) - Math.max(0, t - half));
}

/** Rounds the corners of a line drawn by a finger, in fruit units, and spaces its points evenly. Its ends stay. */
export function smoothLine(line: Point[]): Point[] {
  const spacing = 3;
  const reach = 3;
  const even: Point[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / spacing);
    for (let n = 1; n <= steps; n++)
      even.push([ax + ((bx - ax) * n) / steps, ay + ((by - ay) * n) / steps]);
  }
  // Twice: the second pass also rounds what the first one leaves.
  for (let pass = 0; pass < 2; pass++) {
    const before = [...even];
    before.forEach((_, i) => {
      const near = Math.min(reach, i, before.length - 1 - i);
      let [x, y] = [0, 0];
      for (let k = i - near; k <= i + near; k++) {
        x += before[k][0];
        y += before[k][1];
      }
      even[i] = [x / (near * 2 + 1), y / (near * 2 + 1)];
    });
  }
  return even;
}

/** Douglas-Peucker simplification. */
export function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;
  const first = points[0];
  const last = points[points.length - 1];
  let furthest = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = segmentDistance(...points[i], ...first, ...last);
    if (d > furthest) {
      furthest = d;
      index = i;
    }
  }
  if (furthest < tolerance) return [first, last];
  return [
    ...simplify(points.slice(0, index + 1), tolerance),
    ...simplify(points.slice(index), tolerance).slice(1),
  ];
}
