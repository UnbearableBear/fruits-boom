/** Eases 0..1 to 1 with a small overshoot, like a cartoon pop. */
export function easeOutBack(t: number): number {
  return 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
}

export function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}
