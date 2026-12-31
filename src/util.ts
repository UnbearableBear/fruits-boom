export const TAU = Math.PI * 2;
export const INK = "#4a4066";
export const RAINBOW = [
  "#f28b8b",
  "#f7b27a",
  "#f9dd88",
  "#9bd4a0",
  "#86c5e8",
  "#8c9ee0",
  "#c5a0dc",
];

export type Point = [x: number, y: number];
export interface Circle {
  x: number;
  y: number;
  r: number;
}
export type Context = CanvasRenderingContext2D;

export function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Eases 0..1 to 1 with a small overshoot, like a cartoon pop. */
export function easeOutBack(t: number): number {
  return 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
}

export function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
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

export function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return canvas;
}

/** Frees the memory of an image at once: browsers can take long to do it. It must not be drawn again. */
export function freeCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

export function context2d(
  canvas: HTMLCanvasElement,
  options?: CanvasRenderingContext2DSettings,
): Context {
  const context = canvas.getContext("2d", options);
  if (!context) throw new Error("Canvas 2D is not available");
  return context;
}

export function ellipse(c: Context, x: number, y: number, rx: number, ry: number, angle = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, TAU);
}

export function fillEllipse(
  c: Context,
  color: string,
  x: number,
  y: number,
  rx: number,
  ry: number,
  angle = 0,
): void {
  c.fillStyle = color;
  ellipse(c, x, y, rx, ry, angle);
  c.fill();
}

/** Adds a polyline to the current path. */
export function polyline(c: CanvasPath, points: readonly Point[]): void {
  for (const [x, y] of points) c.lineTo(x, y);
}

/** Mixes two #rrggbb colors; `amount` is the share of the second one. */
export function mixColors(a: string, b: string, amount: number): string {
  const channel = (color: string, i: number) => parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
  const mixed = [0, 1, 2].map((i) =>
    Math.round(channel(a, i) * (1 - amount) + channel(b, i) * amount),
  );
  return `rgb(${mixed.join(",")})`;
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
