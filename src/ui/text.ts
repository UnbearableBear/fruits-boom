import { setFont } from "../design/type.ts";
import type { Context } from "../lib/canvas.ts";

/** Large text, centered, with outlines from the outside to the inside. Their widths are shares of the size. */
export function outlinedText(
  c: Context,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  outlines: readonly (readonly [color: string, width: number])[],
): void {
  setFont(c, size);
  c.lineJoin = "round";
  for (const [outline, width] of outlines) {
    c.strokeStyle = outline;
    c.lineWidth = size * width;
    c.strokeText(text, x, y);
  }
  c.fillStyle = color;
  c.fillText(text, x, y);
}
