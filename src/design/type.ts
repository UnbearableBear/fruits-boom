import type { Context } from "../lib/canvas.ts";

export const FONT = "Lilita";

/** The only font of the game. Text is always centered. */
export function setFont(c: Context, size: number): void {
  c.font = `${size}px ${FONT}, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
}
