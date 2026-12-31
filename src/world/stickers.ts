import { RAINBOW } from "../design/tokens.ts";
import { type Sprite } from "../engine/sprites.ts";
import { context2d, makeCanvas } from "../lib/canvas.ts";
import { pick } from "../lib/math.ts";

const CONFETTI_COLORS = [...RAINBOW, "#fffdf3", "#f5b3cf", "#fdeec0"];

const stars = new Map<string, Sprite>();
const hearts = new Map<string, Sprite>();

function required<K, V>(map: Map<K, V>, key: K): V {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Missing sprite: ${String(key)}`);
  return value;
}

export const star = (color: string = pick(CONFETTI_COLORS)): Sprite => required(stars, color);
export const heart = (): Sprite => required(hearts, pick(CONFETTI_COLORS));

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
  c.lineWidth = 5;
  c.strokeStyle = color;
  c.stroke();
  return sprite;
}

function makeHeart(color: string): Sprite {
  const sprite = makeCanvas(48, 48);
  const c = context2d(sprite);
  c.translate(24, 24);
  c.beginPath();
  c.moveTo(0, 18);
  c.bezierCurveTo(-34, -6, -16, -28, 0, -10);
  c.bezierCurveTo(16, -28, 34, -6, 0, 18);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = "rgba(255,255,255,.9)";
  c.stroke();
  return sprite;
}

/** They do not depend on the size of the screen. */
export function buildStickers(): void {
  for (const color of CONFETTI_COLORS) {
    stars.set(color, makeStar(color));
    hearts.set(color, makeHeart(color));
  }
}
