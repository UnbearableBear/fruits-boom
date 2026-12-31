import { easeInOut } from "../../design/motion.ts";
import { g, view } from "../../engine/view.ts";
import { context2d, freeCanvas, makeCanvas } from "../../lib/canvas.ts";
import { clamp, pick, rand } from "../../lib/math.ts";
import { CORE_PENS, HALO_PENS, drawCuts, drawOpenCuts, slitPens } from "./cuts.ts";
import { smallCopy } from "./grid.ts";
import { makePieces, splitFruit } from "./pieces.ts";
import { addSprite } from "../particles.ts";
import { sfx } from "../sounds.ts";
import { type Piece, type Swelling, game } from "../state.ts";
import { star } from "../stickers.ts";

/*
 * The only way things break in this game: light shines out of their cuts while they swell, then they explode, exactly
 * along these cuts. They were made by a finger, or are cracks that spread from the inside when a finger touched it.
 */

/** From the start to the explosion, in seconds. */
export const SWELL_TIME = 1.15;

function freeStages({ stages }: Swelling): void {
  for (const stage of stages) Object.values(stage).forEach(freeCanvas);
}

function freePieces(pieces: Piece[]): void {
  for (const { image, shared } of pieces) if (!shared) freeCanvas(image);
}

/** Frees a swelling that will not explode, even if its pictures are not all made. */
export function dropSwelling(swelling: Swelling): void {
  swelling.work?.return();
  swelling.work = null;
  if (swelling.shared) return;
  freeStages(swelling);
  freePieces(swelling.pieces);
}

/** Stops the explosions, except these ones. */
export function dropSwellings(isKept: (swelling: Swelling) => boolean = () => false): void {
  for (const swelling of game.swellings) if (!isKept(swelling)) dropSwelling(swelling);
  game.swellings = game.swellings.filter(isKept);
}

export function dropPieces(): void {
  freePieces(game.pieces);
  game.pieces = [];
}

/** How much of the lines shows at each stage. */
const shownAt = (stage: number, stages: number) => (stage + 1) / stages;

/**
 * Something that will swell, with light coming out of its cuts, until it breaks along them. Its pictures and its pieces
 * are slow to make: `prepareMore` does a little of this work, on each frame.
 */
export function makeSwelling(
  options: Pick<Swelling, "kind" | "x" | "y" | "cause" | "lines"> & Partial<Swelling>,
): Swelling {
  const swelling: Swelling = {
    giant: false,
    drawFace: null,
    duration: SWELL_TIME,
    small: false,
    shared: false,
    time: 0,
    progress: 0,
    scale: 1,
    vx: 0,
    vy: 0,
    angle: 0,
    pieces: [],
    stageCount: 1,
    stages: [],
    work: null,
    onBurst: () => {},
    ...options,
  };
  swelling.work = prepare(swelling);
  return swelling;
}

function* prepare(swelling: Swelling): Generator<void, void> {
  const { kind, lines, stages } = swelling;
  smallCopy(kind.whole);
  const { labels, regions, extensions } = splitFruit(kind, lines);
  yield;
  const sharp = Math.min(700, kind.whole.width);
  const count = swelling.stageCount;
  // Once it bursts, only the pieces are still useful.
  const isLate = () => swelling.progress >= 1;
  for (let i = 0; i < count && !isLate(); i++) {
    const shown = shownAt(i, count);
    const visible = lines.map((line) => line.slice(0, Math.max(2, Math.ceil(line.length * shown))));
    if (i === count - 1) visible.push(...extensions);
    const layer = (size: number, pens: [string, number][]) => {
      const canvas = makeCanvas(size, size);
      // The cuts open little by little.
      const thin = pens.map(([color, width]): [string, number] => [
        color,
        width * (0.4 + 0.6 * shown),
      ]);
      drawCuts(context2d(canvas), size, visible, kind, thin);
      return canvas;
    };
    const stage: Swelling["stages"][number] = { slit: layer(sharp, slitPens(kind)) };
    stages.push(stage);
    yield;
    if (isLate()) break;
    stage.core = layer(sharp, CORE_PENS);
    yield;
    if (isLate()) break;
    stage.halo = layer(sharp / 2, HALO_PENS);
    yield;
  }
  swelling.pieces = yield* makePieces(kind, labels, regions, [...lines, ...extensions]);
}

export function prepareMore(swelling: Swelling): void {
  if (swelling.work?.next().done) swelling.work = null;
}

/** Does all the work that is left. */
export function finish(swelling: Swelling): Swelling {
  while (swelling.work) prepareMore(swelling);
  return swelling;
}

/** Starts any explosion: a giant fruit, a flying fruit or a word of the title. A cut has its own sound. */
export function startSwelling(swelling: Swelling): void {
  game.swellings.push(swelling);
  if (swelling.cause === "cracks") sfx.crackle(swelling.duration);
}

/** The stage of the cuts: they are all there well before the end. */
const stageOf = ({ progress, stageCount }: Swelling) =>
  Math.min(stageCount - 1, Math.floor((progress / 0.75) * stageCount));

/** Several fruits can be cut at once: the work of the others waits for the next frame after this time, in ms. */
const WORK_TIME = 2;
/** Each one is the first in turn. */
let turn = 0;

export function updateSwellings(dt: number): void {
  const start = performance.now();
  const { swellings } = game;
  turn++;
  for (let i = 0; i < swellings.length; i++) {
    prepareMore(swellings[(turn + i) % swellings.length]);
    if (performance.now() - start > WORK_TIME) break;
  }
  for (const swelling of game.swellings) updateSwelling(swelling, dt);
  game.swellings = game.swellings.filter((swelling) => swelling.progress < 1);
}

function updateSwelling(swelling: Swelling, dt: number): void {
  const { S, R } = view;
  swelling.time += dt;
  const u = clamp(swelling.time / swelling.duration, 0, 1);
  // A flying fruit slows down in the air.
  const drag = Math.exp(-7 * dt);
  swelling.vx *= drag;
  swelling.vy *= drag;
  swelling.x += swelling.vx * dt;
  swelling.y += swelling.vy * dt;
  swelling.progress = u;
  swelling.scale = 1 + 0.2 * easeInOut(u) + 0.012 * Math.sin(swelling.time * 15) * u;
  const k = swelling.scale;
  if (u > 0.2 && Math.random() < dt * 34) {
    const line = pick(swelling.lines);
    const shown = shownAt(stageOf(swelling), swelling.stageCount);
    const [px, py] = pick(line.slice(0, Math.ceil(line.length * shown)));
    if (Math.hypot(px, py) < 96) {
      const unit = (swelling.kind.radius / 100) * k;
      addSprite(
        star(pick(["#f9dd88", "#fffdf3", "#fdeec0"])),
        swelling.x + px * unit,
        swelling.y + py * unit,
        {
          vx: rand(-0.16, 0.16) * S,
          vy: rand(-0.3, -0.05) * S,
          life: rand(0.5, 0.9),
          size: rand(0.2, 0.36) * R,
          gravity: 0.12 * S,
          drag: 0.5,
          spin: rand(-4, 4),
        },
      );
    }
  }
  if (u < 1) return;
  finish(swelling);
  if (!swelling.shared) freeStages(swelling);
  const cos = Math.cos(swelling.angle);
  const sin = Math.sin(swelling.angle);
  for (const piece of swelling.pieces) {
    const { dx, dy, vx, vy } = piece;
    piece.scale = k;
    piece.angle = swelling.angle;
    piece.x = swelling.x + (dx * cos - dy * sin) * k;
    piece.y = swelling.y + (dx * sin + dy * cos) * k;
    piece.vx = vx * cos - vy * sin;
    piece.vy = vx * sin + vy * cos;
  }
  game.pieces.push(...swelling.pieces);
  game.shake = Math.max(game.shake, swelling.small ? 0.07 : 0.16);
  sfx.explode(swelling.small);
  swelling.onBurst(swelling);
}

export function updatePieces(dt: number): void {
  for (const p of game.pieces) {
    p.vy += 0.46 * view.S * dt;
    p.scale += (1 - p.scale) * Math.min(1, dt * 3);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.spin * dt;
  }
  game.pieces = game.pieces.filter((p) => {
    const visible = p.y < view.H + p.size;
    if (!visible && !p.shared) freeCanvas(p.image);
    return visible;
  });
}

export function drawSwelling(swelling: Swelling): void {
  const { kind, progress } = swelling;
  const glow = swelling.stages[stageOf(swelling)];
  const size = kind.radius * 3;
  const shake = view.R * progress * progress;
  const shakeX = Math.sin(game.time * 46) * 0.05 * shake;
  const shakeY = Math.cos(game.time * 51) * 0.04 * shake;
  const pulse = 0.5 + 0.5 * Math.sin(swelling.time * 11 - 1.2);
  const light = clamp(progress * 2.2, 0, 1);
  const drawLayer = (image?: HTMLCanvasElement) =>
    image && g.drawImage(image, -size / 2, -size / 2, size, size);
  g.save();
  g.translate(swelling.x + shakeX, swelling.y + shakeY);
  g.rotate(swelling.angle);
  g.scale(swelling.scale, swelling.scale);
  drawLayer(kind.whole);
  swelling.drawFace?.(progress);
  // Until its picture is ready.
  if (swelling.cause === "cut" && !glow?.slit) drawOpenCuts(kind, swelling.lines);
  drawLayer(glow?.slit);
  g.globalAlpha = light * (0.62 + 0.38 * pulse);
  drawLayer(glow?.halo);
  g.globalAlpha = light * (0.8 + 0.2 * pulse);
  drawLayer(glow?.core);
  g.restore();
}

export function drawPieces(): void {
  const { D } = view;
  for (const p of game.pieces) {
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.angle);
    g.scale(p.scale, p.scale);
    g.drawImage(p.image, -p.cx, -p.cy, p.image.width / D, p.image.height / D);
    g.restore();
  }
}
