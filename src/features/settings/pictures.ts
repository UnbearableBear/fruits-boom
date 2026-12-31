import { rabbitColors, turtleColors } from "../../design/pictures.ts";
import { pen, stroke } from "../../design/sizes.ts";
import { color } from "../../design/tokens.ts";
import { type Context, fillEllipse } from "../../lib/canvas.ts";

const spot = (fill: string, x: number, y: number, rx: number, ry: number, angle = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" transform="rotate(${angle} ${x} ${y})" />`;

const picture = (...parts: string[]) =>
  `<svg viewBox="-50 -50 110 80" aria-hidden="true">${parts.join("")}</svg>`;

const { skin, shell, spots } = turtleColors;
/** For the easiest level. */
export const TURTLE = picture(
  spot(skin, -22, 20, 9, 8),
  spot(skin, 20, 20, 9, 8),
  spot(skin, 42, -2, 13, 12),
  spot(color.ink, 46, -5, 2.4, 3),
  `<path d="M49.8 2.5A5 5 0 0 1 43.4 5.7" fill="none" stroke="${color.ink}" stroke-width="${pen.fine}" stroke-linecap="round" />`,
  `<path d="M-34 16A34 34 0 0 1 34 16Z" fill="${shell}" />`,
  spot(spots, -14, -1, 8, 6.8),
  spot(spots, 8, -6, 9, 7.65),
  spot(spots, 21, 6, 6, 5.1),
);

const { fur, ear, tail, nose } = rabbitColors;
/** For the hardest level. */
export const RABBIT = picture(
  spot(tail, -32, 8, 9, 9),
  spot(fur, -6, 8, 27, 17),
  spot(fur, -20, 20, 17, 7),
  spot(fur, 18, 22, 12, 5.5),
  spot(ear, 10, -28, 6.5, 20, -29),
  spot(fur, 19, -30, 6.5, 20, -14),
  spot(fur, 25, -6, 16, 14),
  spot(color.ink, 30, -9, 2.4, 3.2),
  spot(nose, 40, -4, 3, 2.4),
);

export const GITHUB = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z" /></svg>`;

/** A wrench, centered on 0,0. `background` shows through its jaw and its hole. */
export function paintWrench(c: Context, r: number, background: string): void {
  c.rotate(Math.PI / 4);
  c.lineCap = "round";
  c.strokeStyle = color.ink;
  c.lineWidth = r * stroke.heavy;
  c.beginPath();
  c.moveTo(0, -r * 0.2);
  c.lineTo(0, r * 0.5);
  c.stroke();
  fillEllipse(c, color.ink, 0, -r * 0.36, r * 0.33, r * 0.33);
  c.strokeStyle = background;
  c.lineWidth = r * stroke.heavy;
  c.beginPath();
  c.moveTo(0, -r * 0.8);
  c.lineTo(0, -r * 0.42);
  c.stroke();
  fillEllipse(c, background, 0, r * 0.5, r * 0.055, r * 0.055);
}
