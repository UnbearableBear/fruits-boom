import { FRUITS, type FruitName } from "./fruits.ts";
import {
  type Context,
  RAINBOW,
  TAU,
  context2d,
  ellipse,
  fillEllipse,
  freeCanvas,
  makeCanvas,
  pick,
  rand,
} from "./util.ts";
import { g, view } from "./view.ts";

type Sprite = HTMLCanvasElement;

export const CONFETTI_COLORS = [...RAINBOW, "#fffdf3", "#f5b3cf", "#fdeec0"];

const stars = new Map<string, Sprite>();
const hearts = new Map<string, Sprite>();
const juiceSplats = new Map<FruitName, Sprite[]>();
export const mudSprites: Sprite[] = [];

/** Sprites painted when first needed, at the current screen size. */
const sized = new Map<string, Sprite>();

export function sizedSprite(key: string, paint: () => Sprite): Sprite {
  let sprite = sized.get(key);
  if (!sprite) sized.set(key, (sprite = paint()));
  return sprite;
}

/**
 * Draws something that does not change from an image, painted once: moving shapes are slow, in Firefox above all.
 * `half` is half the side of the image, and `scale` the current scale of the drawing, so that it stays sharp.
 * `halfWidth` is for images that are not square.
 */
export function drawStill(
  key: string,
  x: number,
  y: number,
  half: number,
  scale: number,
  paint: (c: Context) => void,
  halfWidth = half,
): void {
  const density = scale * view.D;
  const width = Math.ceil(halfWidth * 2 * density);
  const height = Math.ceil(half * 2 * density);
  const sprite = sizedSprite(`${key} ${width} ${height}`, () => {
    const canvas = makeCanvas(width, height);
    const c = context2d(canvas);
    c.translate(width / 2, height / 2);
    c.scale(density, density);
    paint(c);
    return canvas;
  });
  const w = width / density;
  const h = height / density;
  g.drawImage(sprite, x - w / 2, y - h / 2, w, h);
}

/** A plain ellipse, from an image of a disc. Discs double from one image to the next, so few are needed. */
export function drawDisc(color: string, x: number, y: number, rx: number, ry = rx): void {
  const radius = 2 ** Math.max(2, Math.ceil(Math.log2(Math.max(rx, ry) * view.D)));
  const sprite = sizedSprite(`disc ${color} ${radius}`, () => {
    const canvas = makeCanvas(radius * 2 + 2, radius * 2 + 2);
    fillEllipse(context2d(canvas), color, radius + 1, radius + 1, radius, radius);
    return canvas;
  });
  const w = rx * (1 + 1 / radius);
  const h = ry * (1 + 1 / radius);
  g.drawImage(sprite, x - w, y - h, w * 2, h * 2);
}

export function forgetSizedSprites(): void {
  sized.forEach(freeCanvas);
  sized.clear();
}

function required<K, V>(map: Map<K, V>, key: K): V {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Missing sprite: ${String(key)}`);
  return value;
}

export const star = (color: string = pick(CONFETTI_COLORS)): Sprite => required(stars, color);
export const heart = (): Sprite => required(hearts, pick(CONFETTI_COLORS));
export const juiceSplat = (name: FruitName): Sprite => pick(required(juiceSplats, name));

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

function makeJuiceSplat(color: string): Sprite {
  const sprite = makeCanvas(256, 256);
  const c = context2d(sprite);
  c.translate(128, 128);
  fillEllipse(c, color, 0, 0, 44, 40);
  for (let i = 0; i < 13; i++) {
    const angle = (i * TAU) / 13 + rand(-0.2, 0.2);
    const length = rand(48, 104);
    const width = rand(6, 15);
    c.save();
    c.rotate(angle);
    c.beginPath();
    c.moveTo(20, -width);
    c.quadraticCurveTo(length * 0.6, -width * 0.3, length, -width * 0.5);
    c.arc(length, 0, width * 0.7, -Math.PI / 2, Math.PI / 2);
    c.quadraticCurveTo(length * 0.6, width * 0.3, 20, width);
    c.fill();
    c.restore();
  }
  return sprite;
}

function makeMud(): Sprite {
  const sprite = makeCanvas(400, 400);
  const c = context2d(sprite);
  c.translate(200, 185);
  const arms = Array.from({ length: 15 }, (_, i) => ({
    angle: (i * TAU) / 15 + rand(-0.12, 0.12),
    length: rand(95, 172),
    width: rand(12, 27),
  }));
  const blob = (color: string, grow: number) => {
    fillEllipse(c, color, 0, 0, 92 + grow, 84 + grow);
    for (const { angle, length, width } of arms) {
      c.save();
      c.rotate(angle);
      c.beginPath();
      c.moveTo(40, -34 - grow);
      c.quadraticCurveTo(length * 0.7, -width * 0.4 - grow, length, -width * 0.7 - grow);
      c.arc(length, 0, width * 0.8 + grow, -Math.PI / 2, Math.PI / 2);
      c.quadraticCurveTo(length * 0.7, width * 0.4 + grow, 40, 34 + grow);
      c.fill();
      c.restore();
    }
    [-46, 4, 50].forEach((x, i) => {
      c.beginPath();
      c.rect(x - 10 - grow, 40, 20 + grow * 2, 80 + i * 22);
      c.fill();
      ellipse(c, x, 120 + i * 22, 13 + grow, 16 + grow);
      c.fill();
    });
  };
  blob("#5d4a33", 6);
  blob("#94794f", 0);
  fillEllipse(c, "rgba(176,152,104,.85)", -26, -30, 34, 22, -0.5);
  fillEllipse(c, "rgba(108,86,56,.7)", 34, 26, 20, 14);
  fillEllipse(c, "rgba(108,86,56,.7)", -34, 34, 10, 8);
  fillEllipse(c, "rgba(244,234,206,.6)", -44, -46, 12, 7, -0.6);
  return sprite;
}

/** Pre-renders the sprites that do not depend on the screen size. */
export function buildEffectSprites(): void {
  for (const color of CONFETTI_COLORS) {
    stars.set(color, makeStar(color));
    hearts.set(color, makeHeart(color));
  }
  for (const fruit of FRUITS)
    juiceSplats.set(fruit.name, [makeJuiceSplat(fruit.juice), makeJuiceSplat(fruit.juice)]);
  mudSprites.splice(0, mudSprites.length, makeMud(), makeMud());
}
