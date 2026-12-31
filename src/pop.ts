import { sfx } from "./audio.ts";
import { addDrops } from "./effects.ts";
import {
  crackLines,
  finish,
  freeSwelling,
  makeSwelling,
  prepareMore,
  startSwelling,
} from "./explosion.ts";
import { drawFace, drawSickFace } from "./faces.ts";
import { type AnyFruit, FRUITS, ROTTEN } from "./fruits.ts";
import { ROTTEN_JUICE, scoreFruit, spillJuice, splashMud } from "./slicing.ts";
import { type Breakable, type FlyingFruit, type Swelling, game } from "./state.ts";
import { type Point, freeCanvas } from "./util.ts";
import { view } from "./view.ts";

/* Flying fruits explode like the giant ones, only quicker: along the cut, or along cracks when they are touched. */

const POP_TIME = 0.35;
/** Fingers are large and fruits move: a touch this close counts, in fruit radii. */
const REACH = 1.25;

export const breakable = (kind: AnyFruit): Breakable =>
  kind.rotten ? { ...kind, outline: "#5f5c33", juice: ROTTEN_JUICE } : kind;

/** The cracks of each kind of fruit, used again and again: preparing them takes too long for a tap. */
const prepared = new Map<AnyFruit, Swelling>();

function cracksOf(kind: AnyFruit): Swelling {
  let cracks = prepared.get(kind);
  if (!cracks) {
    const lines = crackLines([0], 5, 165);
    cracks = makeSwelling(breakable(kind), { x: 0, y: 0 }, "cracks", lines, () => {});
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
  for (const cracks of prepared.values()) {
    freeSwelling(cracks);
    for (const { image } of cracks.pieces) freeCanvas(image);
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
  return touched ? () => explodeFruit(touched) : null;
}

/** Along this cut, or along cracks. */
export function explodeFruit(fruit: FlyingFruit, cut?: Point[]): void {
  if (fruit.dead) return;
  const { kind, x, y, vx, vy, angle } = fruit;
  fruit.dead = true;
  if (kind.rotten) game.streak = 0;
  else scoreFruit();
  let swelling: Swelling;
  if (cut) {
    swelling = makeSwelling(breakable(kind), fruit, "cut", [cut], () => {});
    sfx.cut(kind.rotten ? kind.source : kind);
    addDrops(x, y, swelling.kind.juice, 6, 0.4 * view.S);
  } else {
    const cracks = finish(cracksOf(kind));
    const pieces = cracks.pieces.map((piece) => ({ ...piece, shared: true }));
    swelling = { ...cracks, x, y, shared: true, pieces };
  }
  startSwelling(
    Object.assign(swelling, {
      vx,
      vy,
      angle,
      small: true,
      duration: POP_TIME,
      drawFace: (progress: number) => {
        if (kind.rotten) drawSickFace(kind);
        else drawFace({ ...fruit, kind }, progress > 0.55 ? "wow" : "laugh");
      },
      onBurst: (burst: Swelling) => {
        if (kind.rotten) splashMud(burst.x, burst.y);
        else spillJuice(kind, burst.x, burst.y);
      },
    }),
  );
}
