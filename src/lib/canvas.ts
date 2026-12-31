import { type Point } from "./geometry.ts";
import { TAU } from "./math.ts";

export type Context = CanvasRenderingContext2D;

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
