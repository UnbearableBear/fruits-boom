import { color } from "../design/tokens.ts";
import { type Context, fillEllipse } from "../lib/canvas.ts";

/** Of the track, in knob radii. */
const TRACK_WIDTH = 0.64;

interface Slider {
  left: number;
  right: number;
  y: number;
  /** From 0 to 1. */
  share: number;
  /** The radius of the knob. */
  r: number;
  /** Of the filled part, and of the knob. */
  accent: string;
}

export function drawSlider(c: Context, { left, right, y, share, r, accent }: Slider): void {
  const x = left + (right - left) * share;
  c.lineCap = "round";
  c.lineWidth = r * TRACK_WIDTH;
  for (const [track, end] of [
    [color.surfaceSunken, right],
    [accent, x],
  ] as const) {
    c.strokeStyle = track;
    c.beginPath();
    c.moveTo(left, y);
    c.lineTo(end, y);
    c.stroke();
  }
  fillEllipse(c, color.ink, x, y, r * 1.12, r * 1.12);
  fillEllipse(c, color.field, x, y, r * 0.92, r * 0.92);
  fillEllipse(c, accent, x, y, r * 0.6, r * 0.6);
}
