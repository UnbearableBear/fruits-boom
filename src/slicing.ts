import { sfx } from "./audio.ts";
import { hardness } from "./difficulty.ts";
import { addDrops, addSprite, celebrate } from "./effects.ts";
import type { Fruit } from "./fruits.ts";
import { star } from "./sprites.ts";
import { type Breakable, type FlyingFruit, type Pointer, game } from "./state.ts";
import { cutShape, shapeOf } from "./silhouette.ts";
import { type Circle, type Point, chordLength, clamp, rand, segmentDistance } from "./util.ts";
import { view } from "./view.ts";

/** A fruit, or a word of the title. */
interface Sliceable extends Pick<FlyingFruit, "x" | "y" | "vx" | "angle"> {
  kind: Pick<Breakable, "inside" | "radius">;
  shape: Point[];
}

/** Splits it along the line through (px, py). Returns the middle of the cut. */
function splitFruit(fruit: Sliceable, angle: number, px: number, py: number): Point {
  const { kind, x, y } = fruit;
  const speed = 0.2 * view.S;
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const wanted = ((px - x) * nx + (py - y) * ny) / kind.radius;
  const cutAngle = angle - fruit.angle;
  const { offset, centers } = cutShape(fruit.shape, cutAngle, wanted);
  const cos = Math.cos(fruit.angle) * kind.radius;
  const sin = Math.sin(fruit.angle) * kind.radius;
  for (const side of [1, -1] as const) {
    const [cx, cy] = centers[side];
    game.halves.push({
      kind,
      x: x + cx * cos - cy * sin,
      y: y + cx * sin + cy * cos,
      cx,
      cy,
      vx: fruit.vx * 0.6 + nx * speed * side,
      vy: -0.1 * view.S + ny * speed * side * 0.6,
      angle: fruit.angle,
      cutAngle,
      cutOffset: offset,
      side,
      spin: side * rand(0.5, 1.1),
    });
  }
  return [x + nx * offset * kind.radius, y + ny * offset * kind.radius];
}

/** Rotten fruit: mud splashes on the screen, then drips away or gets wiped with the finger. */
export function cutRotten(fruit: FlyingFruit, angle: number, px: number, py: number): void {
  const { W, H, S, R } = view;
  fruit.dead = true;
  game.streak = 0;
  const [x, y] = splitFruit({ ...fruit, shape: shapeOf(fruit.kind) }, angle, px, py);
  addDrops(x, y, "#6b5a1e", 22, 0.7 * S);
  sfx.yuck();
  game.sunJoy = 0;
  game.disgust = 2;
  game.mud.push({
    x: fruit.x,
    y: fruit.y,
    size: R * 5.2,
    life: 6,
    sprite: 0,
    time: 0,
  });
  for (let i = 0; i < (hardness() > 4 ? 4 : 3); i++) {
    game.mud.push({
      x: clamp(fruit.x + rand(-0.42, 0.42) * W, W * 0.08, W * 0.92),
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

/** The cut itself: two pieces, juice, stars and sound. */
export function burstFruit(
  fruit: Sliceable & { kind: Pick<Fruit, "juice"> },
  sound: Fruit,
  angle: number,
  px: number,
  py: number,
): void {
  const [x, y] = splitFruit(fruit, angle, px, py);
  spillJuice(fruit.kind, x, y);
  sfx.cut(sound);
}

/** A good fruit was cut or touched. */
export function scoreFruit(fruit: FlyingFruit): void {
  fruit.dead = true;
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

/**
 * Follows a stroke from a to b through a round target. Returns the angle of the cut once the stroke has
 * really crossed it (a simple tap does nothing), else null.
 */
export function crossTarget(
  pointer: Pointer,
  target: object,
  { x, y, r }: Circle,
  [ax, ay, bx, by]: [ax: number, ay: number, bx: number, by: number],
): number | null {
  let crossing = pointer.crossings.find((c) => c.target === target);
  const length = chordLength(x, y, r * 1.08, ax, ay, bx, by);
  if (length <= 0) {
    if (crossing) crossing.target = null;
    return null;
  }
  if (!crossing) {
    crossing = { target, x: ax, y: ay, length: 0 };
    pointer.crossings.push(crossing);
  }
  crossing.length += length;
  if (crossing.length < r * 0.95) return null;
  crossing.target = null;
  return Math.atan2(by - crossing.y, bx - crossing.x);
}

/** Moves a finger from a to b during a round. */
export function slice(pointer: Pointer, ax: number, ay: number, bx: number, by: number): void {
  for (const fruit of game.fruits) {
    const { kind, x, y } = fruit;
    const r = kind.radius;
    if (fruit.dead || y > view.H + r * 0.5) continue;
    const angle = crossTarget(pointer, fruit, { x, y, r }, [ax, ay, bx, by]);
    if (angle === null) continue;
    if (kind.rotten) {
      cutRotten(fruit, angle, bx, by);
    } else {
      scoreFruit(fruit);
      burstFruit({ ...fruit, kind, shape: shapeOf(kind) }, kind, angle, bx, by);
      celebrateCombo(++pointer.cuts);
    }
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
