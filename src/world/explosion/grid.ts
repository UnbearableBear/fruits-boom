import { type Context, context2d, freeCanvas, makeCanvas } from "../../lib/canvas.ts";
import { type Point } from "../../lib/geometry.ts";

/* Small copies of the pictures, to know where they are solid. */

/** The split is computed on a grid of this size, which covers 300 x 300 fruit units. Small fruits need less detail. */
export const gridOf = (picture: HTMLCanvasElement) => (picture.width > 600 ? 360 : 180);
export const SOLID = 110;

/** Small copies: reading a picture back from the graphics card is slow on phones, so it is done once for each one. */
const smallCopies = new WeakMap<HTMLCanvasElement, ImageData>();

export function smallCopy(picture: HTMLCanvasElement): ImageData {
  let copy = smallCopies.get(picture);
  if (!copy) {
    const N = gridOf(picture);
    const canvas = makeCanvas(N, N);
    const c = context2d(canvas, { willReadFrequently: true });
    c.drawImage(picture, 0, 0, N, N);
    copy = c.getImageData(0, 0, N, N);
    freeCanvas(canvas);
    smallCopies.set(picture, copy);
  }
  return copy;
}

/** Is this point, in fruit units, on the picture? */
export function isOn({ data, width: N }: ImageData, [x, y]: Point): boolean {
  const col = Math.floor(((x + 150) * N) / 300);
  const row = Math.floor(((y + 150) * N) / 300);
  return col >= 0 && row >= 0 && col < N && row < N && data[(row * N + col) * 4 + 3] >= SOLID;
}

/** To draw in fruit units on a square picture. */
export function useFruitUnits(c: Context, size: number): void {
  c.setTransform(size / 300, 0, 0, size / 300, size / 2, size / 2);
}
