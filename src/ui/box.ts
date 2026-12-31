import type { Context } from "../lib/canvas.ts";

export function roundedBox(
  c: Context,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  c.fill();
}
