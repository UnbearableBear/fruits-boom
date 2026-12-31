import { drawFace } from "./faces.ts";
import { FRUITS, type Fruit } from "./fruits.ts";
import { fruitBottom } from "./silhouette.ts";
import { burstFruit, crossTarget } from "./slicing.ts";
import { type Pointer, game } from "./state.ts";
import { clamp, shuffled } from "./util.ts";
import { g, isPortrait, view } from "./view.ts";

/* Four fruits come and dance on the results screen. They can be cut too, and then they are gone. */

const BEAT = 60 / 130;
/** They cannot be cut while they come in: the last stroke of the round may still be going. */
const ENTRANCE_TIME = 0.6;

interface Dancer {
  fruit: Fruit;
  cut: boolean;
}

let dancers: Dancer[] = [];

export function chooseDancers(): void {
  dancers = shuffled(FRUITS)
    .slice(0, 4)
    .map((fruit) => ({ fruit, cut: false }));
}

/** Evenly spaced. In landscape, the play button takes the middle place of five. */
function dancerSpot(i: number): { x: number; ground: number; r: number } {
  const { W, H, R } = view;
  if (isPortrait()) return { x: (W * (i + 0.5)) / 4, ground: H * 0.79 + W * 0.13, r: W * 0.1 };
  const r = Math.min(R * 0.98, W * 0.074);
  return { x: W * [0.1, 0.3, 0.7, 0.9][i], ground: H * 0.752 + r * 1.3, r };
}

interface Pose {
  x: number;
  y: number;
  r: number;
  angle: number;
  squash: number;
}

function dancerPose({ fruit }: Dancer, i: number): Pose {
  const beat = (game.phaseTime - 1.03) / BEAT;
  const { x, ground, r } = dancerSpot(i);
  const sway = Math.sin(((beat + (i % 2)) * Math.PI) / 2);
  const bigBeat = ((beat % 8) + 8) % 8 >= 6;
  const jump = Math.abs(Math.sin(beat * Math.PI)) * (bigBeat ? 0.46 : 0.2);
  // Squashed against the ground.
  const squash = 1 - 0.06 * Math.pow(1 - Math.abs(sway), 3);
  const y = ground - (jump + fruitBottom(fruit) * squash) * r;
  return { x, y, r, angle: sway * 0.13, squash };
}

/** Moves a finger from a to b on the results screen. */
export function sliceDancers(
  pointer: Pointer,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): void {
  if (game.phaseTime < ENTRANCE_TIME) return;
  dancers.forEach((dancer, i) => {
    if (dancer.cut) return;
    const { fruit } = dancer;
    const { x, y, r, angle } = dancerPose(dancer, i);
    const cutAngle = crossTarget(pointer, dancer, { x, y, r }, [ax, ay, bx, by]);
    if (cutAngle === null) return;
    dancer.cut = true;
    const kind = { ...fruit, radius: r };
    burstFruit({ kind, x, y, vx: 0, angle }, kind, cutAngle, bx, by);
  });
}

export function drawDancers(): void {
  if (game.phase !== "results") return;
  dancers.forEach((dancer, i) => {
    const entrance = 1 - Math.pow(1 - clamp((game.phaseTime - i * 0.05) / 0.3, 0, 1), 3);
    if (dancer.cut || entrance <= 0) return;
    const { fruit } = dancer;
    const { x, y, r, angle, squash } = dancerPose(dancer, i);
    g.save();
    g.translate(x, y + view.H * 0.62 * (1 - entrance));
    g.scale(1, squash);
    g.rotate(angle);
    g.drawImage(fruit.whole, -r * 1.5, -r * 1.5, r * 3, r * 3);
    g.scale(r / fruit.radius, r / fruit.radius);
    drawFace(
      { kind: fruit, x, y, angle: 0, blinkOffset: i * 0.8, blinkEvery: 3.4 },
      Math.floor(game.time * 1.2 + i) % 2 ? "laugh" : "smile",
    );
    g.restore();
  });
}

/** For the tests: where the remaining dancers are. */
export function dancerPositions(): Pose[] {
  return dancers.flatMap((dancer, i) => (dancer.cut ? [] : dancerPose(dancer, i)));
}
