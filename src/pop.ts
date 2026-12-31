import { FRUITS, type Fruit } from "./fruits.ts";
import {
  type Preparation,
  crackLines,
  finish,
  freeSwelling,
  prepareMore,
  prepareSwelling,
  startSwelling,
} from "./giant.ts";
import { cutRotten, scoreFruit, spillJuice } from "./slicing.ts";
import { type FlyingFruit, game } from "./state.ts";
import { freeCanvas, rand } from "./util.ts";

/* A flying fruit explodes when it is touched: the explosion of the giant fruits, only quicker. */

const POP_TIME = 0.35;
/** Fingers are large and fruits move: a touch this close counts, in fruit radii. */
const REACH = 1.25;

/** One explosion for each kind of fruit, used again and again: preparing it takes too long for a tap. */
const prepared = new Map<Fruit, Preparation>();

function preparationOf(kind: Fruit): Preparation {
  let preparation = prepared.get(kind);
  if (!preparation) {
    const work = prepareSwelling(kind, { x: 0, y: 0 }, crackLines([0], 5, 165), 1, () => {});
    prepared.set(kind, (preparation = { work, ready: null }));
  }
  return preparation;
}

/** Does a little of the work, on each frame of a round. */
export function preparePops(): void {
  const next = FRUITS.find((kind) => !preparationOf(kind).ready);
  if (next) prepareMore(preparationOf(next));
}

/** The fruits are painted again when the size of the screen changes. */
export function forgetPops(): void {
  game.pieces = game.pieces.filter((piece) => !piece.shared);
  for (const { ready } of prepared.values()) {
    if (!ready) continue;
    freeSwelling(ready);
    for (const { image } of ready.pieces) freeCanvas(image);
  }
  prepared.clear();
}

/** What a tap here does to the closest flying fruit. */
export function popAt(x: number, y: number): (() => void) | null {
  let closest: FlyingFruit | undefined;
  let best = REACH;
  for (const fruit of game.fruits) {
    const distance = Math.hypot(fruit.x - x, fruit.y - y) / fruit.kind.radius;
    if (fruit.dead || distance >= best) continue;
    best = distance;
    closest = fruit;
  }
  const touched = closest;
  return touched ? () => popFruit(touched) : null;
}

function popFruit(fruit: FlyingFruit): void {
  if (fruit.dead) return;
  const { kind, x, y, vx, vy, angle } = fruit;
  if (kind.rotten) {
    cutRotten(fruit, rand(-0.6, 0.6), x, y);
    return;
  }
  scoreFruit(fruit);
  const ready = finish(preparationOf(kind));
  startSwelling({
    ...ready,
    x,
    y,
    vx,
    vy,
    angle,
    face: { ...fruit, kind },
    duration: POP_TIME,
    shared: true,
    pieces: ready.pieces.map((piece) => ({ ...piece, shared: true })),
    onBurst: (swelling) => spillJuice(kind, swelling.x, swelling.y),
  });
}
