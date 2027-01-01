import { type Point } from "../lib/geometry.ts";
import { TAU } from "../lib/math.ts";
import { type Prize } from "./state.ts";

/* The pictures that fireworks draw in the sky, dot by dot. */

/** One dot of a flower, from -1 to 1. Its color is a place in `prizeColors`. */
type Dot = [x: number, y: number, color: number];
const [STEM, HEART, PETALS] = [0, 1, 2];
/** The middle of the flower, above its stem. */
export const FLOWER_Y = -0.32;
/** Of the largest flower, with the dew around it. */
export const FLOWER_RADIUS = 0.8;

/** The outline of all the petals at once: round bumps around the middle. */
const ring = (petals: number, radius: number, depth: number, count: number, color: number): Dot[] =>
  around(
    Array.from({ length: petals * 24 }, (_, i): Point => {
      const a = (i / (petals * 24)) * TAU;
      const r = radius * (1 - depth + depth * Math.sqrt(Math.abs(Math.cos((a * petals) / 2))));
      return [Math.sin(a) * r, FLOWER_Y - Math.cos(a) * r];
    }),
    count,
    color,
  );

const circle = (radius: number, count: number, color: number): Dot[] =>
  ring(1, radius, 0, count, color);

/** From the flower down to the ground, with a slight curve. */
const stem = (top: number): Dot[] =>
  Array.from({ length: 17 }, (_, i): Dot => {
    const y = top + ((1 - top) * i) / 16;
    return [stemX(y), y, STEM];
  });
const stemX = (y: number) => 0.06 * Math.sin((y - FLOWER_Y) * 2.4);

/** On the right with a side of 1, on the left with -1. */
const leaf = (side: number, y: number, length: number): Dot[] =>
  around(
    Array.from({ length: 24 }, (_, i): Point => {
      const t = i < 12 ? i / 12 : 2 - i / 12;
      const width = Math.sin(t * Math.PI) * length * 0.24 * (i < 12 ? 1 : -1);
      return [
        stemX(y) + side * (t * 0.9 * length + width * 0.45),
        y - t * 0.45 * length + width * 0.9,
      ];
    }),
    Math.round(length * 52),
    STEM,
  );

/** As high as the flowers. */
const heart = (size: number, count: number, color: number): Dot[] =>
  around(
    Array.from({ length: 60 }, (_, i): Point => {
      const a = (i / 60) * TAU;
      const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      return [Math.sin(a) ** 3 * size, FLOWER_Y - (y / 16) * size];
    }),
    count,
    color,
  );

export const prizeDots: Record<Prize, () => Dot[]> = {
  heart: () => [...heart(0.9, 32, 0), ...heart(0.45, 14, 1)],
  daisy: () => [...ring(5, 0.5, 0.5, 60, PETALS), ...circle(0.11, 9, HEART), ...stem(0.2)],
  cosmos: () => [
    ...ring(8, 0.6, 0.34, 92, PETALS),
    ...ring(8, 0.36, 0.34, 48, PETALS + 1),
    ...circle(0.13, 12, HEART),
    ...stem(0.34),
    ...leaf(1, 0.85, 0.44),
  ],
  dahlia: () => [
    ...ring(12, 0.66, 0.24, 112, PETALS),
    ...ring(10, 0.49, 0.26, 78, PETALS + 1),
    ...ring(8, 0.33, 0.28, 48, PETALS + 2),
    ...circle(0.16, 15, HEART),
    ...circle(0.07, 7, HEART),
    // Dew all around.
    ...circle(FLOWER_RADIUS, 24, PETALS + 3),
    ...stem(0.38),
    ...leaf(1, 0.9, 0.5),
    ...leaf(-1, 0.8, 0.46),
  ],
};

/** Points at the same distance from each other, all around a closed shape. */
function around(shape: Point[], count: number, color: number): Dot[] {
  const sides = shape.map((from, i) => {
    const to = shape[(i + 1) % shape.length];
    return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]) };
  });
  const gap = sides.reduce((sum, { length }) => sum + length, 0) / count;
  const dots: Dot[] = [];
  let next = 0;
  for (const { from, to, length } of sides) {
    for (; next < length; next += gap) {
      const t = next / length;
      dots.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, color]);
    }
    next -= length;
  }
  return dots;
}
