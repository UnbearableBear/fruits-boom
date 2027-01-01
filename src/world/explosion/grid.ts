import { type Context, context2d, freeCanvas, makeCanvas } from "../../lib/canvas.ts";
import { type Point } from "../../lib/geometry.ts";

/* Small copies of the pictures, to know where they are solid. */

/** The split is computed on a grid of this size, which covers 300 x 300 fruit units. Small fruits need less detail. */
export const gridOf = (picture: HTMLCanvasElement) => (picture.width > 600 ? 360 : 180);
export const SOLID = 110;

/** Small copies: reading a picture back from the graphics card is slow on phones, so it is done once for each one. */
const smallCopies = new WeakMap<HTMLCanvasElement, ImageData>();

/** Paints the small copy from the same shapes, instead of reading the picture back from the graphics card. */
export function paintSmallCopy(
  picture: HTMLCanvasElement,
  paint: (c: Context, size: number) => void,
): void {
  const N = gridOf(picture);
  const canvas = makeCanvas(N, N);
  const c = context2d(canvas, { willReadFrequently: true });
  paint(c, N);
  smallCopies.set(picture, c.getImageData(0, 0, N, N));
  freeCanvas(canvas);
}

/** For a picture with the same shape as another one. */
export function shareSmallCopy(from: HTMLCanvasElement, to: HTMLCanvasElement): void {
  smallCopies.set(to, smallCopy(from));
}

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

/** Length of the part of segment a-b that is on the picture. In fruit units. */
export function lengthOn(copy: ImageData, [ax, ay]: Point, [bx, by]: Point): number {
  const length = Math.hypot(bx - ax, by - ay);
  const steps = Math.ceil(length / 3);
  let inside = 0;
  for (let i = 0.5; i < steps; i++)
    if (isOn(copy, [ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps])) inside++;
  return steps && (length * inside) / steps;
}

/** To draw in fruit units on a square picture. */
export function useFruitUnits(c: Context, size: number): void {
  c.setTransform(size / 300, 0, 0, size / 300, size / 2, size / 2);
}
