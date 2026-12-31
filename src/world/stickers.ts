import { pen } from "../design/sizes.ts";
import { CONFETTI, color } from "../design/tokens.ts";
import { type Sprite } from "../engine/sprites.ts";
import { context2d, makeCanvas } from "../lib/canvas.ts";
import { alpha } from "../lib/color.ts";
import { pick } from "../lib/math.ts";

const stars = new Map<string, Sprite>();
const hearts = new Map<string, Sprite>();

/** Painted when first needed, then kept: they do not depend on the size of the screen. */
function sticker(all: Map<string, Sprite>, shade: string, make: (shade: string) => Sprite): Sprite {
  let sprite = all.get(shade);
  if (!sprite) all.set(shade, (sprite = make(shade)));
  return sprite;
}

export const star = (shade: string = pick(CONFETTI)): Sprite => sticker(stars, shade, makeStar);
export const heart = (): Sprite => sticker(hearts, pick(CONFETTI), makeHeart);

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
