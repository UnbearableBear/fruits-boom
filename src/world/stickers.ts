import { pen } from "../design/sizes.ts";
import { CONFETTI, color } from "../design/tokens.ts";
import { type Sprite } from "../engine/sprites.ts";
import { context2d, makeCanvas } from "../lib/canvas.ts";
import { alpha } from "../lib/color.ts";
import { pick } from "../lib/math.ts";

const stars = new Map<string, Sprite>();
const hearts = new Map<string, Sprite>();

function required<K, V>(map: Map<K, V>, key: K): V {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Missing sprite: ${String(key)}`);
  return value;
}

export const star = (shade: string = pick(CONFETTI)): Sprite => required(stars, shade);
export const heart = (): Sprite => required(hearts, pick(CONFETTI));

function makeStar(color: string): Sprite {
  const sprite = makeCanvas(48, 48);
  const c = context2d(sprite);
  c.translate(24, 25);
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 10 : 21;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
  c.lineJoin = "round";
  c.fillStyle = color;
  c.fill();
  c.lineWidth = pen.medium;
  c.strokeStyle = color;
  c.stroke();
  return sprite;
}

function makeHeart(shade: string): Sprite {
  const sprite = makeCanvas(48, 48);
  const c = context2d(sprite);
  c.translate(24, 24);
  c.beginPath();
  c.moveTo(0, 18);
  c.bezierCurveTo(-34, -6, -16, -28, 0, -10);
  c.bezierCurveTo(16, -28, 34, -6, 0, 18);
  c.closePath();
  c.fillStyle = shade;
  c.fill();
  c.lineWidth = pen.fine;
  c.strokeStyle = alpha(color.onAccent, 0.9);
  c.stroke();
  return sprite;
}

/** They do not depend on the size of the screen. */
export function buildStickers(): void {
  for (const shade of CONFETTI) {
    stars.set(shade, makeStar(shade));
    hearts.set(shade, makeHeart(shade));
  }
}
