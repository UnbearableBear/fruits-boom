import { clamp } from "../lib/math.ts";

/* How things move: always one of these durations, with one of these curves. The rhythm of the game itself, such as the
 * time between two fruits, stays with its rules. */

/** In seconds. */
export const duration = {
  /** A button that goes down. */
  instant: 0.12,
  /** A small reaction, or something that leaves. */
  fast: 0.2,
  /** Something that appears. */
  normal: 0.3,
  /** Something that comes from further away, or fades in. */
  slow: 0.45,
  /** What children have to notice and follow. */
  grand: 0.7,
};

/** From the first light to the explosion, in seconds: a flying fruit, a word that was cut, then anything large. */
export const swellTime = { small: 0.35, medium: 0.6, large: 1.15 };

/** How far something is after `age` seconds, from 0 to 1. */
export function progress(age: number, time: number): number {
  return clamp(age / time, 0, 1);
}

/** Eases 0..1 to 1 with a small overshoot, like a cartoon pop. */
export function easeOutBack(t: number): number {
  return 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
}

/** Fast, then slower and slower. */
export function easeOut(t: number): number {
  return 1 - (1 - t) ** 2;
}

export function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Wobbles like jelly around 0, less and less, after `age` seconds. */
export function jelly(age: number): number {
  return Math.exp(-5 * age) * Math.sin(15 * age);
}
