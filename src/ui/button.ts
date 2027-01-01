import { duration } from "../design/motion.ts";
import { stroke } from "../design/sizes.ts";
import { type ButtonColors, color } from "../design/tokens.ts";
import { play } from "../engine/audio.ts";
import { drawStill } from "../engine/sprites.ts";
import { g } from "../engine/view.ts";
import { type Context, fillEllipse } from "../lib/canvas.ts";
import { alpha } from "../lib/color.ts";
import { type Circle, inCircle } from "../lib/geometry.ts";
import { TAU } from "../lib/math.ts";

/* Thick buttons, for children. They sink into a white base while pressed, and work once released. */

interface ButtonOptions {
  /** Where the button is, or null while it cannot be pressed: it is not drawn either. */
  place: () => Circle | null;
  colors: ButtonColors;
  /** From 0 to 1, for a button that grows as it comes, and shrinks as it leaves. */
  presence?: () => number;
  /** Draws the symbol, centered on 0,0. A `shadow` color replaces its own colors. */
  symbol: (c: Context, r: number, shadow?: string) => void;
  /** Runs when the finger lifts: browsers only allow some things, like full screen, at that very moment. */
  onRelease?: () => void;
  /** The action itself, once the button has been seen going down. */
  onPress: () => void;
}

/** A disc with some thickness, seen slightly from above. */
function drawThickDisc(c: Context, color: string, r: number, top: number, bottom: number): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(0, top, r, Math.PI, 0);
  c.arc(0, bottom, r, 0, Math.PI);
  c.closePath();
  c.fill();
}

/** Every button of the game. */
export const buttons: Button[] = [];

export class Button {
  private readonly options: ButtonOptions;
  private hold: { id: number; inside: boolean; released: boolean; time: number } | null = null;
  /** From 0 (up) to 1 (fully down). */
  private sink = 0;

  constructor(options: ButtonOptions) {
    this.options = options;
    buttons.push(this);
  }

  isOver(x: number, y: number, margin = 1.12): boolean {
    const place = this.options.place();
    return !!place && inCircle(place, x, y, margin);
  }

  /** Returns true if the button is under the finger. */
  press(id: number, x: number, y: number): boolean {
    if (!this.isOver(x, y)) return false;
    if (!this.hold?.released) this.hold = { id, inside: true, released: false, time: 0 };
    play("tap", 0, 0.85, 0.8);
    return true;
  }

  /** Returns true if this finger is holding the button. Sliding well away from it cancels the press. */
  drag(id: number, x: number, y: number): boolean {
    if (this.hold?.id !== id || this.hold.released) return false;
    this.hold.inside = this.isOver(x, y, 1.5);
    return true;
  }

  release(id: number): void {
    if (this.hold?.id !== id || this.hold.released) return;
    if (!this.hold.inside) {
      this.hold = null;
      return;
    }
    this.hold.released = true;
    this.options.onRelease?.();
  }

  /** Forgets this finger, or any finger. A button already released still does its job. */
  cancel(id?: number): void {
    if (this.hold?.released || (id !== undefined && this.hold?.id !== id)) return;
    this.hold = null;
  }

  update(dt: number): void {
    const { hold } = this;
    this.sink += ((hold?.inside ? 1 : 0) - this.sink) * Math.min(1, dt * 35);
    if (!hold) return;
    hold.time += dt;
    // It stays down for a moment, so that a quick tap shows too.
    if (!hold.released || hold.time < duration.instant) return;
    this.hold = null;
    this.sink = 0;
    play("tap", 0, 1.2, 0.6);
    this.options.onPress();
  }

  draw(): void {
    const place = this.options.place();
    if (!place) return;
    const { x, y, r } = place;
    g.save();
    const presence = this.options.presence?.() ?? 1;
    g.globalAlpha = presence;
    g.translate(x, y);
    g.scale(0.5 + presence * 0.5, 0.5 + presence * 0.5);
    if (this.sink < 0.01) {
      drawStill(`button ${this.options.colors.side}`, 0, 0, r * 1.3, 1, (c) => this.paint(c, r, 0));
    } else {
      this.paint(g, r, this.sink);
    }
    g.restore();
  }

  private paint(c: Context, r: number, sink: number): void {
    const { symbol } = this.options;
    const { up, down, side } = this.options.colors;
    const base = r * 0.08;
    const top = base - r * (0.14 - 0.1 * sink);
    const face = r * 0.82;
    // The shadow and the white base stay still: only the colored part goes down into it.
    fillEllipse(c, color.shadow, 0, base + r * 0.11, r * 1.03, r * 1.01);
    drawThickDisc(c, color.surfaceSunken, r, base, base + r * 0.06);
    fillEllipse(c, color.surface, 0, base, r, r);
    drawThickDisc(c, side, face, top, base);
    const light = c.createLinearGradient(0, top - face, 0, top + face);
    const shades = sink > 0.5 ? down : up;
    light.addColorStop(0, shades[0]);
    light.addColorStop(1, shades[1]);
    c.fillStyle = light;
    c.beginPath();
    c.arc(0, top, face, 0, TAU);
    c.fill();
    // Light along the upper edge.
    c.lineCap = "round";
    c.lineWidth = r * stroke.hairline;
    c.strokeStyle = alpha(color.onAccent, 0.65 - 0.4 * sink);
    c.beginPath();
    c.arc(0, top, face * 0.91, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
    c.lineJoin = "round";
    c.translate(0, top + r * 0.055);
    symbol(c, r, side);
    c.translate(0, -r * 0.055);
    symbol(c, r);
  }
}
