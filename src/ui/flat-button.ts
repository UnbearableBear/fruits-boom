import { color } from "../design/tokens.ts";
import { type Context, fillEllipse } from "../lib/canvas.ts";

/*
 * Flat buttons are for grown-ups: they are small, and do not move. Children get the thick ones of `button.ts`, which
 * sink under the finger.
 */

/** A flat round button, centered on 0,0: a colored face with a rim, or only the rim. */
export function paintFlatButton(c: Context, r: number, face: string = color.surface): void {
  fillEllipse(c, color.shadow, 0, r * 0.1, r * 1.05, r * 1.05);
  fillEllipse(c, color.surface, 0, 0, r, r);
  if (face !== color.surface) fillEllipse(c, face, 0, 0, r * 0.84, r * 0.84);
}
