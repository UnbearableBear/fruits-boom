import { type AnyFruit, FRUITS, type Fruit, type FruitName, renderInside } from "./fruits.ts";
import { type Point, clamp, context2d, makeCanvas } from "./util.ts";
import { view } from "./view.ts";

/* The real shape of each fruit, as a grid of points. The unit is the fruit radius, from its center. */

const GRID = 48;
/** Sprites are three radii wide. */
const SPRITE = 3;
/** The smaller piece of a cut fruit is at least this share of it, so that there are always two. */
const SMALLEST_PIECE = 0.12;

interface Silhouette {
  points: Point[];
  bottom: number;
}

/** Fruits have the same shape at every size, so each one is measured only once. */
const silhouettes = new Map<FruitName, Silhouette>();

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

function measure(fruit: Fruit): Silhouette {
  const points = readShape(renderInside(fruit, GRID / SPRITE / view.D));
  return { points, bottom: Math.max(...points.map(([, y]) => y)) };
}

function silhouette(fruit: AnyFruit): Silhouette {
  const source = fruit.rotten ? fruit.source : fruit;
  let result = silhouettes.get(source.name);
  if (!result) silhouettes.set(source.name, (result = measure(source)));
  return result;
}

/** Reading pixels is slow: do it at the start rather than during a cut. */
export function measureFruits(): void {
  FRUITS.forEach(silhouette);
}

export const shapeOf = (fruit: AnyFruit): Point[] => silhouette(fruit).points;

/** How far the fruit goes below its center. */
export function fruitBottom(fruit: AnyFruit): number {
  return silhouette(fruit).bottom;
}

const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / (values.length || 1);
const center = (points: Point[]): Point => [
  average(points.map(([x]) => x)),
  average(points.map(([, y]) => y)),
];

export interface Cut {
  /** Distance from the fruit center to the cut, along its normal. */
  offset: number;
  /** Center of the piece on each side of the cut. */
  centers: Record<1 | -1, Point>;
}

/** Cuts a shape along a line. A cut that would barely touch it is moved just enough to leave two pieces. */
export function cutShape(points: Point[], angle: number, wanted: number): Cut {
  const height = ([x, y]: Point) => y * Math.cos(angle) - x * Math.sin(angle);
  const heights = points.map(height).sort((a, b) => a - b);
  const at = (share: number) => heights[Math.floor(share * (heights.length - 1))] ?? 0;
  const offset = clamp(wanted, at(SMALLEST_PIECE), at(1 - SMALLEST_PIECE));
  return {
    offset,
    centers: {
      1: center(points.filter((p) => height(p) > offset)),
      [-1]: center(points.filter((p) => height(p) <= offset)),
    },
  };
}
