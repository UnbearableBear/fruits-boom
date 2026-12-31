import { corner, stroke } from "../design/sizes.ts";
import { color } from "../design/tokens.ts";
import { setFont } from "../design/type.ts";
import type { Context } from "../lib/canvas.ts";
import { roundedBox } from "./box.ts";

/** A check mark, centered on x, y. `size` is the side of the box around it. */
export function checkMark(c: Context, x: number, y: number, size: number): void {
  c.strokeStyle = color.onAccent;
  c.lineWidth = size * stroke.bold;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(x - size * 0.24, y + size * 0.02);
  c.lineTo(x - size * 0.05, y + size * 0.21);
  c.lineTo(x + size * 0.26, y - size * 0.19);
  c.stroke();
}

interface Checkbox {
  label: string;
  /** The middle of the box. */
  x: number;
  y: number;
  /** The size of the text. */
  size: number;
  checked: boolean;
  /** From 1 to 0 just after a tap: the box swells. */
  bump: number;
}

export function drawCheckbox(c: Context, { label, x, y, size, checked, bump }: Checkbox): void {
  const side = size * 1.35 * (1 + 0.2 * bump);
  const face = checked ? color.positive : color.field;
  roundedBox(c, face, x - side / 2, y - side / 2, side, side, side * corner.control);
  c.lineWidth = size * stroke.bold;
  c.strokeStyle = color.ink;
  c.stroke();
  if (checked) checkMark(c, x, y, side);
  setFont(c, size, "left");
  c.fillStyle = checked ? color.ink : color.inkMuted;
  c.fillText(label, x + size * 1.44, y);
}
