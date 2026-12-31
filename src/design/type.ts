import type { Context } from "../lib/canvas.ts";

export const FONT = "Lilita";

/** The only font of the game. Text is always centered on its height. */
export function setFont(c: Context, size: number, align: CanvasTextAlign = "center"): void {
  c.font = `${size}px ${FONT}, sans-serif`;
  c.textAlign = align;
  c.textBaseline = "middle";
}
