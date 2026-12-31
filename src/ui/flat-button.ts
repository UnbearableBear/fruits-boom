import { color } from "../design/tokens.ts";
import { type Context, fillEllipse } from "../lib/canvas.ts";

/**
 * A flat round button, centered on 0,0, for grown-ups: it is small, and does not move. Children get the thick ones of
 * `button.ts`, which sink under the finger.
 */
export function paintFlatButton(c: Context, r: number): void {
  fillEllipse(c, color.shadow, 0, r * 0.1, r * 1.05, r * 1.05);
  fillEllipse(c, color.surface, 0, 0, r, r);
}
