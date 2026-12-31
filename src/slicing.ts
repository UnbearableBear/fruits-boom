import { sfx } from "./audio.ts";
import { explodeFruit } from "./pop.ts";
import { hardness } from "./difficulty.ts";
import { addDrops, addSprite, celebrate } from "./effects.ts";
import type { Fruit } from "./fruits.ts";
import { star } from "./sprites.ts";
import { type Crossing, type Pointer, game } from "./state.ts";
import {
  type Circle,
  type Point,
  chordLength,
  clamp,
  rand,
  segmentDistance,
  smoothLine,
} from "./util.ts";
import { view } from "./view.ts";

export const ROTTEN_JUICE = "#6b5a1e";

/** Rotten fruit: mud splashes on the screen, then drips away or gets wiped with the finger. */
export function splashMud(x: number, y: number): void {
  const { W, H, S, R } = view;
  addDrops(x, y, ROTTEN_JUICE, 22, 0.7 * S);
  sfx.yuck();
  game.sunJoy = 0;
  game.disgust = 2;
  game.mud.push({
    x,
    y,
    size: R * 5.2,
    life: 6,
    sprite: 0,
    time: 0,
  });
  for (let i = 0; i < (hardness() > 4 ? 4 : 3); i++) {
    game.mud.push({
      x: clamp(x + rand(-0.42, 0.42) * W, W * 0.08, W * 0.92),
      y: rand(0.2, 0.78) * H,
      size: R * rand(2.6, 4),
      life: rand(4.5, 6),
      sprite: i % 2,
      time: -rand(0.05, 0.25),
    });
  }
}

/** Drops and stars, where a fruit opens. */
export function spillJuice({ juice }: Pick<Fruit, "juice">, x: number, y: number): void {
  const { S, R } = view;
  addDrops(x, y, juice, 14, 0.55 * S);
  for (let i = 0; i < 4; i++) {
    addSprite(star(), x, y, {
      vx: rand(-0.3, 0.3) * S,
      vy: rand(-0.5, 0) * S,
      life: rand(0.5, 0.8),
      size: rand(0.2, 0.34) * R,
      gravity: 0.7 * S,
      drag: 0.5,
      spin: rand(-5, 5),
    });
  }
}

/** A good fruit was cut or touched. */
export function scoreFruit(): void {
  game.score++;
  game.streak++;
  game.sunJoy = Math.max(game.sunJoy, 0.6);
  if (game.streak % 5 === 0) {
    celebrate(Math.min(5, 1 + game.streak / 5), 0.35, "streak");
    game.sunJoy = 2;
  }
}

/** Several fruits cut in one stroke. */
function celebrateCombo(count: number): void {
  if (count < 2) return;
  celebrate(2, 0.3, "streak");
  if (count === 2) {
    game.sunJoy = 2;
  }
}

/** What a finger can go through: a fruit, or a word of the title, whose letters are circles. */
interface Target {
  x: number;
  y: number;
  angle: number;
  radius: number;
  circles: Circle[];
  /** The finger is out this far from all the circles, in circle radii. */
  exit: number;
}

type Segment = [ax: number, ay: number, bx: number, by: number];

/** A finger enters a target this far from its circles, in circle radii. */
const ENTRY = 1.08;

/**
 * Follows a finger from a to b through a target. The target is cut exactly along this path once the finger has really
 * crossed it, and lifts or leaves it: however long the cut is, it is never over before. A simple tap does nothing.
 */
export function followCut(
  pointer: Pointer,
  key: object,
  target: () => Target,
  [ax, ay, bx, by]: Segment,
  cut: Crossing["cut"],
): void {
  const { circles } = target();
  let crossing = pointer.crossings.find((c) => c.target === key);
  const length = Math.max(
    ...circles.map((c) => chordLength(c.x, c.y, c.r * ENTRY, ax, ay, bx, by)),
  );
  if (!crossing) {
    if (length <= 0) return;
    const path: Point[] = [];
    const follow = (px: number, py: number) => {
      const now = target();
      const cos = (Math.cos(now.angle) * 100) / now.radius;
      const sin = (Math.sin(now.angle) * 100) / now.radius;
      const [dx, dy] = [px - now.x, py - now.y];
      const end: Point = [dx * cos + dy * sin, dy * cos - dx * sin];
      // Straight from the last point, as seen from the target: its own move and the one of the finger are one move.
      // The points are close: the cut is only drawn, and only shines, where they are on the fruit.
      const [x, y] = path[path.length - 1] ?? end;
      const steps = Math.max(1, Math.ceil(Math.hypot(end[0] - x, end[1] - y) / 4));
      for (let i = 1; i <= steps; i++)
        path.push([x + ((end[0] - x) * i) / steps, y + ((end[1] - y) * i) / steps]);
      return now.circles.some((c) => Math.hypot(c.x - px, c.y - py) < c.r * now.exit);
    };
    follow(ax, ay);
    crossing = {
      target: key,
      path,
      length: 0,
      needed: circles[0].r * 0.95,
      moved: true,
      follow,
      cut,
    };
    pointer.crossings.push(crossing);
  }
  crossing.length += length;
  crossing.moved = true;
  if (!crossing.follow(bx, by)) endCrossing(pointer, crossing);
}

function endCrossing(pointer: Pointer, crossing: Crossing): void {
  pointer.crossings = pointer.crossings.filter((c) => c !== crossing);
  if (crossing.length >= crossing.needed) crossing.cut(crossing.path);
}

/** The cuts being made through this target, with the shape that they will have in the end. */
export function openCuts(key: object): Point[][] {
  const paths: Point[][] = [];
  for (const { crossings } of game.pointers.values())
    for (const { target, path } of crossings) if (target === key) paths.push(smoothLine(path));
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

/** Moves a finger from a to b during a round. */
export function slice(pointer: Pointer, ...segment: Segment): void {
  for (const fruit of game.fruits) {
    const { kind } = fruit;
    const { radius } = kind;
    if (fruit.dead || fruit.y > view.H + radius * 0.5) continue;
    const target = () => {
      const { x, y, angle } = fruit;
      return { x, y, angle, radius, circles: [{ x, y, r: radius }], exit: 1.15 };
    };
    followCut(pointer, fruit, target, segment, (path) => {
      if (fruit.dead || !game.fruits.includes(fruit)) return;
      explodeFruit(fruit, path);
      if (!kind.rotten) celebrateCombo(++pointer.cuts);
    });
  }
}

let lastWipe = 0;

export function wipeMud(ax: number, ay: number, bx: number, by: number): void {
  const distance = Math.hypot(bx - ax, by - ay);
  for (const mud of game.mud) {
    if (mud.time <= 0.25 || segmentDistance(mud.x, mud.y, ax, ay, bx, by) >= mud.size * 0.36)
      continue;
    mud.life = Math.min(mud.life, 3.5) - distance / (view.R * 2.2);
    if (game.time - lastWipe > 0.16) {
      lastWipe = game.time;
      sfx.wipe();
    }
  }
}
