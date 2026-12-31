import { type Context, context2d, fillEllipse, freeCanvas, makeCanvas } from "../lib/canvas.ts";
import { g, view } from "./view.ts";

export type Sprite = HTMLCanvasElement;

/** Sprites painted when first needed, at the current screen size. */
const sized = new Map<string, Sprite>();

export function sizedSprite(
  key: string,
  width: number,
  height: number,
  paint: (c: Context) => void,
): Sprite {
  let sprite = sized.get(key);
  if (!sprite) {
    sized.set(key, (sprite = makeCanvas(width, height)));
    paint(context2d(sprite));
  }
  return sprite;
}

/** Draws a square image, centered on 0,0. */
export function drawCentered(image: Sprite, size: number): void {
  g.drawImage(image, -size / 2, -size / 2, size, size);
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
  const sprite = sizedSprite(`${key} ${width} ${height}`, width, height, (c) => {
    c.translate(width / 2, height / 2);
    c.scale(density, density);
    paint(c);
  });
  const w = width / density;
  const h = height / density;
  g.drawImage(sprite, x - w / 2, y - h / 2, w, h);
}

/** A plain ellipse, from an image of a disc. Discs double from one image to the next, so few are needed. */
export function drawDisc(color: string, x: number, y: number, rx: number, ry = rx): void {
  const radius = 2 ** Math.max(2, Math.ceil(Math.log2(Math.max(rx, ry) * view.D)));
  const side = radius * 2 + 2;
  const sprite = sizedSprite(`disc ${color} ${radius}`, side, side, (c) =>
    fillEllipse(c, color, radius + 1, radius + 1, radius, radius),
  );
  const w = rx * (1 + 1 / radius);
  const h = ry * (1 + 1 / radius);
  g.drawImage(sprite, x - w, y - h, w * 2, h * 2);
}

/** Frees the ones that are no longer needed: those whose key starts like this. */
export function forgetSprites(prefix: string): void {
  for (const [key, sprite] of sized) {
    if (!key.startsWith(prefix)) continue;
    freeCanvas(sprite);
    sized.delete(key);
  }
}

export function forgetSizedSprites(): void {
  sized.forEach(freeCanvas);
  sized.clear();
}
