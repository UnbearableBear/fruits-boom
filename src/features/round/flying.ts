import { swellTime } from "../../design/motion.ts";
import { confettiLife, confettiSize } from "../../design/sizes.ts";
import { g, view } from "../../engine/view.ts";
import { type Point } from "../../lib/geometry.ts";
import { rand } from "../../lib/math.ts";
import { type Segment, followCut, openCuts } from "../../world/cutting.ts";
import { crackLines, drawOpenCuts } from "../../world/explosion/cuts.ts";
import {
  dropSwelling,
  finish,
  makeSwelling,
  prepareMore,
  startSwelling,
} from "../../world/explosion/swelling.ts";
import { celebrate } from "../../world/fireworks.ts";
import { type AnyFruit, FRUITS, type Fruit, ROTTEN } from "../../world/fruits/fruits.ts";
import { addDrops, addSprite } from "../../world/particles.ts";
import { sfx } from "../../world/sounds.ts";
import { type FlyingFruit, type Pointer, type Swelling, game } from "../../world/state.ts";
import { star } from "../../world/stickers.ts";
import { drawFace, drawFlies, drawSickFace, drawStink } from "./faces.ts";
import { splashMud } from "./mud.ts";

/** Drops and stars, where a fruit opens. */
function spillJuice({ juice }: Pick<Fruit, "juice">, x: number, y: number): void {
  const { S, R } = view;
  addDrops(x, y, juice, 14, 0.55 * S);
  for (let i = 0; i < 4; i++) {
    addSprite(star(), x, y, {
      vx: rand(-0.3, 0.3) * S,
      vy: rand(-0.5, 0) * S,
      life: rand(...confettiLife.short),
      size: rand(...confettiSize.small) * R,
      gravity: 0.7 * S,
      drag: 0.5,
      spin: rand(-5, 5),
    });
  }
}

/** A good fruit was cut or touched. */
function scoreFruit(): void {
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

/** Fruits wait below the screen before they fly. */
const isInReach = ({ kind, y, dead }: FlyingFruit): boolean =>
  !dead && y <= view.H + kind.radius * 0.5;

/** Moves a finger from a to b during a round. */
export function slice(pointer: Pointer, ...segment: Segment): void {
  for (const fruit of game.fruits) {
    const { kind } = fruit;
    const { radius } = kind;
    if (!isInReach(fruit)) continue;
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

/* Flying fruits explode like the giant ones, only quicker: along the cut, or along cracks when they are touched. */

/** Fingers are large and fruits move: a touch this close counts, in fruit radii. */
const REACH = 1.25;

/** The cracks of each kind of fruit, used again and again: preparing them takes too long for a tap. */
const prepared = new Map<AnyFruit, Swelling>();

function cracksOf(kind: AnyFruit): Swelling {
  let cracks = prepared.get(kind);
  if (!cracks) {
    const lines = crackLines([0], 5, 165);
    cracks = makeSwelling({ kind, x: 0, y: 0, cause: "cracks", lines });
    prepared.set(kind, cracks);
  }
  return cracks;
}

/** Does a little of the work, on each frame of a round. */
export function preparePops(): void {
  const next = [...FRUITS, ...ROTTEN].find((kind) => cracksOf(kind).work);
  if (next) prepareMore(cracksOf(next));
}

/** The fruits are painted again when the size of the screen changes. */
export function forgetPops(): void {
  game.pieces = game.pieces.filter((piece) => !piece.shared);
  prepared.forEach(dropSwelling);
  prepared.clear();
}

/** What a tap here does to the closest flying fruit. */
export function popAt(x: number, y: number): (() => void) | null {
  let closest: FlyingFruit | undefined;
  let best = REACH;
  for (const fruit of game.fruits) {
    const distance = Math.hypot(fruit.x - x, fruit.y - y) / fruit.kind.radius;
    if (!isInReach(fruit) || distance >= best) continue;
    best = distance;
    closest = fruit;
  }
  const touched = closest;
  return touched ? () => explodeFruit(touched) : null;
}

/** Along this cut, or along cracks. */
function explodeFruit(fruit: FlyingFruit, cut?: Point[]): void {
  if (fruit.dead) return;
  const { kind, x, y, vx, vy, angle } = fruit;
  fruit.dead = true;
  if (kind.rotten) game.streak = 0;
  else scoreFruit();
  const motion = {
    x,
    y,
    vx,
    vy,
    angle,
    small: true,
    duration: swellTime.small,
    drawFace: (progress: number) => {
      if (kind.rotten) drawSickFace(kind);
      else drawFace({ ...fruit, kind }, progress > 0.55 ? "wow" : "laugh");
    },
    onBurst: (burst: Swelling) => {
      if (kind.rotten) splashMud(burst.x, burst.y);
      else spillJuice(kind, burst.x, burst.y);
    },
  };
  if (cut) {
    sfx.cut(kind.rotten ? kind.source : kind);
    addDrops(x, y, kind.juice, 6, 0.4 * view.S);
    startSwelling(makeSwelling({ kind, cause: "cut", lines: [cut], ...motion }));
  } else {
    const cracks = finish(cracksOf(kind));
    const pieces = cracks.pieces.map((piece) => ({ ...piece, shared: true }));
    startSwelling({ ...cracks, ...motion, shared: true, pieces });
  }
}

export function updateFruits(dt: number): void {
  const { W, H } = view;
  const T = game.time;
  for (const fruit of game.fruits) {
    const r = fruit.kind.radius;
    fruit.vy += fruit.gravity * dt;
    fruit.x += fruit.vx * dt;
    fruit.y += fruit.vy * dt;
    fruit.angle = Math.sin(T * fruit.wobble * 0.6 + fruit.phase) * 0.22;
    if ((fruit.x < r && fruit.vx < 0) || (fruit.x > W - r && fruit.vx > 0)) fruit.vx *= -0.6;
    if (fruit.vy > 0 && fruit.y > H + r * 1.2) {
      fruit.dead = true;
      if (game.phase === "playing" && !fruit.kind.rotten) game.streak = 0;
    }
  }
  game.fruits = game.fruits.filter((f) => !f.dead);
}

export function drawFruit(fruit: FlyingFruit): void {
  const { kind } = fruit;
  const size = kind.radius * 3;
  const squash = 1 + 0.02 * Math.sin(game.time * 4 + fruit.phase);
  if (kind.rotten) drawStink(fruit);
  g.save();
  g.translate(fruit.x, fruit.y);
  g.rotate(fruit.angle);
  g.scale(squash, 2 - squash);
  g.drawImage(kind.whole, -size / 2, -size / 2, size, size);
  if (kind.rotten) {
    drawSickFace(kind);
  } else {
    const nearTop = fruit.vy < 0 && fruit.vy > -0.25 * view.H;
    drawFace({ ...fruit, kind }, nearTop ? "wow" : "smile");
  }
  const cuts = openCuts(fruit);
  if (cuts.length) drawOpenCuts(kind, cuts);
  g.restore();
  if (kind.rotten) drawFlies(fruit);
}
