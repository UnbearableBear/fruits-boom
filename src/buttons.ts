import { play } from "./audio.ts";
import { type Circle, TAU, fillEllipse, inCircle } from "./util.ts";
import { g } from "./view.ts";

/* Round buttons that sink into a white base while pressed, and work once released. */

/** Shortest time a button stays down, so that a quick tap shows too. */
const PRESS_TIME = 0.12;

interface ButtonOptions {
  /** Where the button is, or null while it cannot be pressed: it is not drawn either. */
  place: () => Circle | null;
  /** Colors of the face when up and when down, from top to bottom, and of the side. */
  up: [string, string];
  down: [string, string];
  side: string;
  /** Draws the symbol, centered on 0,0. A `shadow` color replaces its own colors. */
  symbol: (r: number, shadow?: string) => void;
  /** Runs when the finger lifts: browsers only allow some things, like full screen, at that very moment. */
  onRelease?: () => void;
  /** The action itself, once the button has been seen going down. */
  onPress: () => void;
}

/** A disc with some thickness, seen slightly from above. */
function drawThickDisc(color: string, r: number, top: number, bottom: number): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(0, top, r, Math.PI, 0);
  g.arc(0, bottom, r, 0, Math.PI);
  g.closePath();
  g.fill();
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
    if (!hold.released || hold.time < PRESS_TIME) return;
    this.hold = null;
    this.sink = 0;
    play("tap", 0, 1.2, 0.6);
    this.options.onPress();
  }

  draw(): void {
    const { up, down, side, symbol } = this.options;
    const place = this.options.place();
    if (!place) return;
    const { x, y, r } = place;
    const { sink } = this;
    const base = r * 0.13;
    const top = base - r * (0.24 - 0.2 * sink);
    const face = r * 0.82;
    g.save();
    g.translate(x, y);
    // The shadow and the white base stay still: only the colored part goes down into it.
    fillEllipse(g, "rgba(74,64,102,.28)", 0, base + r * 0.13, r * 1.03, r * 1.01);
    drawThickDisc("#d9d0c4", r, base, base + r * 0.06);
    fillEllipse(g, "#fffaf0", 0, base, r, r);
    drawThickDisc(side, face, top, base);
    const light = g.createLinearGradient(0, top - face, 0, top + face);
    const colors = sink > 0.5 ? down : up;
    light.addColorStop(0, colors[0]);
    light.addColorStop(1, colors[1]);
    g.fillStyle = light;
    g.beginPath();
    g.arc(0, top, face, 0, TAU);
    g.fill();
    // Light along the upper edge.
    g.lineCap = "round";
    g.lineWidth = r * 0.05;
    g.strokeStyle = `rgba(255,255,255,${0.65 - 0.4 * sink})`;
    g.beginPath();
    g.arc(0, top, face * 0.91, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
    g.lineJoin = "round";
    g.translate(0, top + r * 0.055);
    symbol(r, side);
    g.translate(0, -r * 0.055);
    symbol(r);
    g.restore();
  }
}
