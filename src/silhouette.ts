import { type AnyFruit, FRUITS, type Fruit, type FruitName, renderInside } from "./fruits.ts";
import { type Point, clamp, context2d, makeCanvas } from "./util.ts";
import { view } from "./view.ts";

/* The real shape of each fruit, as a grid of points. The unit is the fruit radius, from its center. */

const GRID = 48;
/** Sprites are three radii wide. */
const SPRITE = 3;
/** The smaller piece of a cut fruit is at least this share of it, so that there are always two. */
const SMALLEST_PIECE = 0.12;

/** Fruits have the same shape at every size, so each one is measured only once. */
const silhouettes = new Map<FruitName, Point[]>();

/** Reads the shape from a square picture, three radii wide. */
export function readShape(image: HTMLCanvasElement): Point[] {
  const c = context2d(makeCanvas(GRID, GRID), { willReadFrequently: true });
  c.drawImage(image, 0, 0, GRID, GRID);
  const { data } = c.getImageData(0, 0, GRID, GRID);
  const at = (i: number) => ((i + 0.5) / GRID - 0.5) * SPRITE;
  const points: Point[] = [];
  for (let i = 0; i < GRID * GRID; i++) {
    if (data[i * 4 + 3] >= 128) points.push([at(i % GRID), at(Math.floor(i / GRID))]);
  }
  return points;
}

const measure = (fruit: Fruit): Point[] => readShape(renderInside(fruit, GRID / SPRITE / view.D));

export function shapeOf(fruit: AnyFruit): Point[] {
  const source = fruit.rotten ? fruit.source : fruit;
  let result = silhouettes.get(source.name);
  if (!result) silhouettes.set(source.name, (result = measure(source)));
  return result;
}

/** Reading pixels is slow: do it at the start rather than during a cut. */
export function measureFruits(): void {
  FRUITS.forEach(shapeOf);
}

/**
 * A straight cut through a shape, in hundredths of its radius. A cut that would barely touch it is moved just enough to
 * leave two pieces.
 */
export function cutLine(shape: Point[], angle: number, wanted: number): Point[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const heights = shape.map(([x, y]) => y * cos - x * sin).sort((a, b) => a - b);
  const at = (share: number) => heights[Math.floor(share * (heights.length - 1))] ?? 0;
  const offset = clamp(wanted, at(SMALLEST_PIECE), at(1 - SMALLEST_PIECE)) * 100;
  const line: Point[] = [];
  for (let along = -215; along <= 215; along += 10)
    line.push([along * cos - offset * sin, along * sin + offset * cos]);
  return line;
}
