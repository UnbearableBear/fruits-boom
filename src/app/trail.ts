import { duration, progress } from "../design/motion.ts";
import { RAINBOW, color } from "../design/tokens.ts";
import { g, view } from "../engine/view.ts";
import { TAU, clamp } from "../lib/math.ts";
import { type Pointer, game } from "../world/state.ts";

const TRAIL_TIME = 0.26;

/** On a curve through four points, between the second and the third (Catmull-Rom). */
const curve = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** It shows while the finger is active, and ends under a finger that is down. */
export function visibleTrail(
  { trail, activeUntil, x, y }: Pointer,
  isDown: boolean,
): Pointer["trail"] {
  const { time } = game;
  if (time > activeUntil) return [];
  return isDown ? [...trail, { x, y, time }] : trail;
}

/**
 * The colored ribbon behind a finger: a rainbow during a streak. One curve, that gets thinner little by little. The
 * faster the finger, the longer the ribbon: it shrinks to a dot under a finger that stops.
 */
export function drawTrail(pointer: Pointer, isDown: boolean): void {
  const { color: start, trailTime = TRAIL_TIME, activeUntil } = pointer;
  const T = game.time;
  while (pointer.trail.length && T - pointer.trail[0].time > trailTime) pointer.trail.shift();
  const trail = visibleTrail(pointer, isDown);
  if (!trail.length) return;
  const last = trail.length - 1;
  // It gets thinner before the finger is no longer active.
  const strength = progress(activeUntil - T, duration.fast);
  const widthAt = (i: number) =>
    strength * (last ? i / last : 1) * (1 - (T - trail[i].time) / trailTime);
  const spots: { x: number; y: number; k: number; hue: number }[] = [];
  for (let i = 1; i <= last; i++) {
    const [a, b, c, d] = [
      trail[Math.max(0, i - 2)],
      trail[i - 1],
      trail[i],
      trail[Math.min(last, i + 1)],
    ];
    const steps = clamp(Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / (view.R * 0.12)), 1, 6);
    const hue = game.streak >= 5 ? (start + Math.floor(i / 3)) % RAINBOW.length : start;
    for (let n = i === 1 ? 0 : 1; n <= steps; n++) {
      const t = n / steps;
      spots.push({
        x: curve(a.x, b.x, c.x, d.x, t),
        y: curve(a.y, b.y, c.y, d.y, t),
        k: Math.max(0, widthAt(i - 1) * (1 - t) + widthAt(i) * t),
        hue,
      });
    }
  }
  if (!last) spots.push({ ...trail[0], k: widthAt(0), hue: start });
  for (const core of [false, true]) {
    const radiusOf = (k: number) => ((core ? 0.16 : 0.42) * view.R * k + 1) / 2;
    g.beginPath();
    spots.forEach(({ x, y, k, hue }, i) => {
      const r = radiusOf(k);
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, TAU);
      const next = spots[i + 1];
      if (next) {
        // The sides of the ribbon, always in the direction of the circles: where shapes overlap, they add up.
        const length = Math.hypot(next.x - x, next.y - y) || 1;
        const [nx, ny] = [(next.y - y) / length, (x - next.x) / length];
        const r2 = radiusOf(next.k);
        g.moveTo(x + nx * r, y + ny * r);
        g.lineTo(next.x + nx * r2, next.y + ny * r2);
        g.lineTo(next.x - nx * r2, next.y - ny * r2);
        g.lineTo(x - nx * r, y - ny * r);
        g.closePath();
      }
      if (next && (core || next.hue === hue)) return;
      g.fillStyle = core ? color.onAccent : RAINBOW[hue];
      g.fill();
      g.beginPath();
    });
  }
}
