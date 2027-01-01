import { view } from "../engine/view.ts";
import {
  type Circle,
  type Point,
  chordLength,
  inCircle,
  smoothLine,
  toLocal,
} from "../lib/geometry.ts";
import { type Crossing, type Pointer, game } from "./state.ts";

/** What a finger can go through: a fruit, or a word of the title, whose letters are circles. */
interface Target {
  x: number;
  y: number;
  angle: number;
  radius: number;
  circles: Circle[];
  /** The finger is out this far from all the circles, in circle radii. */
  exit: number;
  /** How far a finger has to go into it, in pixels, if that is more than usual. */
  minCut?: number;
}

export type Segment = [ax: number, ay: number, bx: number, by: number];

/** A finger enters a target this far from its circles, in circle radii. */
const ENTRY = 1.08;

/**
 * An active finger that goes this far into something cuts it, in base fruit radii, unless it only scratches it: the
 * trail shows when a finger is active, and has to tell the truth. Only the words of the title ask for more.
 */
const MIN_CUT = 0.25;
/** After a scratch, it has to go this much further before we look again: this is slow. In base fruit radii. */
const RETRY_LENGTH = 0.08;

/** A finger must be this fast to start a cut, in base fruit radii per second. */
const MIN_SPEED = 3;
/** It stays active for a moment after that, in seconds: its trail does not flicker around this speed. */
const ACTIVE_TIME = 0.5;
/** The speed is measured over this time, in seconds. */
const SPEED_TIME = 0.1;
/** Right after a touch there is less to measure: as if it took this long, or a finger that trembles would be fast. */
const MIN_SPEED_TIME = 0.08;

/**
 * An active finger can cut, and its trail shows. It becomes active with its speed, then stays so as long as it goes on
 * with a cut, even slowly.
 */
export function keepActive(pointer: Pointer): void {
  pointer.activeUntil = Math.max(pointer.activeUntil, game.time + ACTIVE_TIME);
}

/** Makes a finger active if it goes to this point fast enough. */
export function updateSpeed(pointer: Pointer, x: number, y: number): void {
  const recent = pointer.trail.find(({ time }) => game.time - time <= SPEED_TIME);
  // Without any recent point, it was resting where it is now.
  const from = recent ?? { x: pointer.x, y: pointer.y, time: game.time - SPEED_TIME };
  const distance = Math.hypot(x - from.x, y - from.y);
  if (distance >= MIN_SPEED * view.R * Math.max(game.time - from.time, MIN_SPEED_TIME))
    keepActive(pointer);
}

/** The longest part of a segment that is inside one of these circles. */
const lengthInside = (circles: Circle[], segment: Segment): number =>
  Math.max(...circles.map((c) => chordLength(c.x, c.y, c.r * ENTRY, ...segment)));

/**
 * Follows a finger from a to b through a target. The target is cut exactly along this path once the finger has really
 * crossed it, and lifts or leaves it: however long the cut is, it is never over before. A tap or a still finger does
 * nothing. `target` returns null once there is nothing left to cut: another finger may have been faster.
 */
export function followCut(
  pointer: Pointer,
  key: object,
  target: () => Target | null,
  [ax, ay, bx, by]: Segment,
  cut: Crossing["cut"],
): void {
  const first = target();
  if (!first) return;
  const { circles, minCut = 0 } = first;
  let crossing = pointer.crossings.find((c) => c.target === key);
  if (!crossing) {
    if (lengthInside(circles, [ax, ay, bx, by]) <= 0) return;
    const path: Point[] = [];
    const isPressed = !!pointer.tap?.act && circles.some((c) => inCircle(c, ax, ay, ENTRY));
    let last = { px: ax, py: ay, ...first };
    const follow = (px: number, py: number) => {
      const now = target();
      if (!now) return false;
      if (game.time <= pointer.activeUntil) {
        keepActive(pointer);
        // As if the target had not moved: it also flies into the finger.
        const from: Point = [last.px + now.x - last.x, last.py + now.y - last.y];
        made.length += lengthInside(now.circles, [...from, px, py]);
        made.reach = Math.max(made.reach, Math.hypot(px - ax, py - ay));
      }
      last = { px, py, ...now };
      path.push(toLocal(now, px, py));
      return now.circles.some((c) => inCircle(c, px, py, now.exit));
    };
    const made: Crossing = {
      target: key,
      path,
      length: 0,
      reach: isPressed ? 0 : Infinity,
      // A flick is enough where the finger was put down.
      minCut: Math.max(isPressed ? 0 : minCut, MIN_CUT * view.R),
      moved: true,
      follow,
      cut,
      plan: null,
      plannedPoints: 0,
      plannedLength: -Infinity,
    };
    follow(ax, ay);
    crossing = made;
    pointer.crossings.push(crossing);
  }
  crossing.moved = true;
  if (!crossing.follow(bx, by)) endCrossing(pointer, crossing);
}

/** Has the finger gone far enough for a cut, if it lifts now? */
const isLongEnough = ({ length, reach, minCut }: Crossing): boolean =>
  Math.min(length, reach) >= minCut;

/** Slow, so only when the path has grown. If its end makes it a scratch, the cut that already shows is kept. */
function planCut(crossing: Crossing): void {
  const { path, plannedPoints } = crossing;
  if (plannedPoints === path.length) return;
  crossing.plannedPoints = path.length;
  crossing.plannedLength = crossing.length;
  crossing.plan = crossing.cut(smoothLine(path)) ?? crossing.plan;
}

/** Is the target sure to be cut? */
function isOpen(crossing: Crossing): boolean {
  const { plan, length, plannedLength } = crossing;
  if (!plan && isLongEnough(crossing) && length - plannedLength >= RETRY_LENGTH * view.R)
    planCut(crossing);
  return crossing.plan !== null;
}

/** Does a cut of this finger show on something? */
export const isCutting = (pointer: Pointer): boolean => pointer.crossings.some(isOpen);

function endCrossing(pointer: Pointer, crossing: Crossing): void {
  pointer.crossings = pointer.crossings.filter((c) => c !== crossing);
  if (!isLongEnough(crossing)) return;
  planCut(crossing);
  crossing.plan?.();
}

export function isBeingCut(key: object): boolean {
  return [...game.pointers.values()].some((p) => p.crossings.some((c) => c.target === key));
}

/**
 * The cuts being made through this target, with the shape that they will have in the end. Only those that are sure: what
 * opens on the screen is always cut once the finger lifts.
 */
export function openCuts(key: object): Point[][] {
  const paths: Point[][] = [];
  for (const { crossings } of game.pointers.values())
    for (const crossing of crossings)
      if (crossing.target === key && isOpen(crossing)) paths.push(smoothLine(crossing.path));
  return paths;
}

/** The finger has lifted. */
export function endCuts(pointer: Pointer): void {
  for (const crossing of pointer.crossings) endCrossing(pointer, crossing);
}

/** Fruits also move under fingers that stay still, and leave them. */
export function updateCuts(): void {
  for (const pointer of game.pointers.values()) {
    for (const crossing of pointer.crossings) {
      if (crossing.moved) {
        crossing.moved = false;
        continue;
      }
      const { path } = crossing;
      const isInside = crossing.follow(pointer.x, pointer.y);
      const [last, now] = path.slice(-2);
      if (now && Math.hypot(now[0] - last[0], now[1] - last[1]) < 2) path.pop();
      if (!isInside) endCrossing(pointer, crossing);
    }
  }
}
