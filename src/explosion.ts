import { sfx } from "./audio.ts";
import { addSprite } from "./effects.ts";
import { star } from "./sprites.ts";
import { type Breakable, type Piece, type Swelling, game } from "./state.ts";
import {
  type Context,
  type Point,
  TAU,
  clamp,
  context2d,
  easeInOut,
  freeCanvas,
  makeCanvas,
  pick,
  polyline,
  rand,
  simplify,
} from "./util.ts";
import { g, view } from "./view.ts";

/*
 * The only way things break in this game: light shines out of their cuts while they swell, then they explode, exactly
 * along these cuts. They were made by a finger, or are cracks that spread from the inside when a finger touched it.
 */

/** From the start to the explosion, in seconds. */
export const SWELL_TIME = 1.15;

/* ---------- Splitting the fruit along the strokes ---------- */

/** The split is computed on a grid of this size, which covers 300 x 300 fruit units. Small fruits need less detail. */
const gridOf = (picture: HTMLCanvasElement) => (picture.width > 600 ? 360 : 180);
const SOLID = 110;
/** Of the gap between the pieces, in fruit units. */
const CUT_WIDTH = 5;

interface Region {
  id: number;
  count: number;
  sumX: number;
  sumY: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Finds the connected solid areas, largest first. */
function findRegions(c: Context, N: number): { labels: Int16Array; regions: Region[] } {
  const pixels = c.getImageData(0, 0, N, N).data;
  const labels = new Int16Array(N * N);
  const stack = new Int32Array(N * N);
  const regions: Region[] = [];
  let id = 0;
  for (let i = 0; i < N * N; i++) {
    if (labels[i] || pixels[i * 4 + 3] < SOLID) continue;
    id++;
    const region: Region = { id, count: 0, sumX: 0, sumY: 0, x0: N, y0: N, x1: 0, y1: 0 };
    let height = 0;
    const visit = (cell: number) => {
      if (labels[cell] || pixels[cell * 4 + 3] < SOLID) return;
      labels[cell] = id;
      stack[height++] = cell;
    };
    visit(i);
    while (height) {
      const cell = stack[--height];
      const x = cell % N;
      const y = (cell - x) / N;
      region.count++;
      region.sumX += x;
      region.sumY += y;
      region.x0 = Math.min(region.x0, x);
      region.x1 = Math.max(region.x1, x);
      region.y0 = Math.min(region.y0, y);
      region.y1 = Math.max(region.y1, y);
      if (x > 0) visit(cell - 1);
      if (x < N - 1) visit(cell + 1);
      if (y > 0) visit(cell - N);
      if (y < N - 1) visit(cell + N);
    }
    regions.push(region);
  }
  const kept = regions
    .filter((r) => r.count > N * N * 0.003)
    .sort((a, b) => b.count - a.count)
    .slice(0, 40);
  return { labels, regions: kept };
}

/** Small copies: reading a picture back from the graphics card is slow on phones, so it is done once for each one. */
const smallCopies = new WeakMap<HTMLCanvasElement, ImageData>();

function smallCopy(picture: HTMLCanvasElement): ImageData {
  let copy = smallCopies.get(picture);
  if (!copy) {
    const N = gridOf(picture);
    const canvas = makeCanvas(N, N);
    const c = context2d(canvas, { willReadFrequently: true });
    c.drawImage(picture, 0, 0, N, N);
    copy = c.getImageData(0, 0, N, N);
    freeCanvas(canvas);
    smallCopies.set(picture, copy);
  }
  return copy;
}

/** Is this point, in fruit units, on the picture? */
function isOn({ data, width: N }: ImageData, [x, y]: Point): boolean {
  const col = Math.floor(((x + 150) * N) / 300);
  const row = Math.floor(((y + 150) * N) / 300);
  return col >= 0 && row >= 0 && col < N && row < N && data[(row * N + col) * 4 + 3] >= SOLID;
}

/** To draw in fruit units on a square picture. */
function useFruitUnits(c: Context, size: number): void {
  c.setTransform(size / 300, 0, 0, size / 300, size / 2, size / 2);
}

/** Opens these lines in a picture: the gaps between the pieces. */
const cutOut = (c: Context, lines: Point[][]) => strokeLines(c, lines, [["#000", CUT_WIDTH]]);

/** Cuts a fruit along the strokes. Returns its regions and the short cuts added to reach the edge. */
function splitFruit(fruit: Breakable, lines: Point[][]) {
  const copy = smallCopy(fruit.inside);
  const N = copy.width;
  const canvas = makeCanvas(N, N);
  const c = context2d(canvas, { willReadFrequently: true });
  c.putImageData(copy, 0, 0);
  c.globalCompositeOperation = "destination-out";
  useFruitUnits(c, N);
  const extensions: Point[][] = [];

  /** Extends the end of a stroke to the edge of the fruit, if it is within reach. */
  const extend = (end: Point, previous: Point, reach: number) => {
    const length = Math.hypot(end[0] - previous[0], end[1] - previous[1]) || 1;
    const ux = (end[0] - previous[0]) / length;
    const uy = (end[1] - previous[1]) / length;
    for (let d = 0; d <= reach; d += 1.5) {
      if (isOn(copy, [end[0] + ux * d, end[1] + uy * d])) continue;
      if (d === 0) return;
      const target: Point = [end[0] + ux * (d + 6), end[1] + uy * (d + 6)];
      extensions.push([end, target]);
      cutOut(c, [[end, target]]);
      return;
    }
  };

  // Only cut where the finger went. The thin skin left near the edge (under 14% of the radius) gives way.
  cutOut(c, lines);
  for (const line of lines) {
    const s = simplify(line, 9);
    const n = s.length;
    if (n < 2) continue;
    extend(s[0], s[1], 14);
    extend(s[n - 1], s[n - 2], 14);
    for (let i = 1; i < n - 1; i++) extend(s[i], s[i - 1], 14);
  }
  let result = findRegions(c, N);
  if (result.regions.length < 2) {
    // The stroke stayed in the middle: carry it through to the edges.
    const s = simplify(lines[0], 9);
    const n = s.length;
    extend(s[0], s[1], 300);
    extend(s[n - 1], s[n - 2], 300);
    result = findRegions(c, N);
  }
  if (result.regions.length < 2) {
    // The stroke only took a sliver off the edge: crack the fruit from there, through its center.
    const [x, y] = lines[0][lines[0].length >> 1];
    const k = 200 / (Math.hypot(x, y) || 1);
    const crack: Point[] =
      k < 200
        ? [
            [x * k, y * k],
            [-x * k, -y * k],
          ]
        : [
            [0, -200],
            [0, 200],
          ];
    extensions.push(crack);
    cutOut(c, [crack]);
    result = findRegions(c, N);
  }
  freeCanvas(canvas);
  return { ...result, extensions };
}

const OUTLINE_OFFSETS: Point[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-0.7, -0.7],
  [0.7, -0.7],
  [-0.7, 0.7],
  [0.7, 0.7],
];
const MARGIN = 5;

/** The inside of a fruit without its cuts, at full size: the edges of the pieces come from here. */
function cutPicture({ inside }: Breakable, cuts: Point[][]): HTMLCanvasElement {
  const { width } = inside;
  const picture = makeCanvas(width, width);
  const c = context2d(picture);
  c.drawImage(inside, 0, 0);
  c.globalCompositeOperation = "destination-out";
  useFruitUnits(c, width);
  cutOut(c, cuts);
  return picture;
}

/** Takes the piece of one region out of this picture, and adds an outline. */
function renderRegion(
  fruit: Breakable,
  picture: HTMLCanvasElement,
  labels: Int16Array,
  region: Region,
): HTMLCanvasElement {
  const N = gridOf(fruit.inside);
  const w = region.x1 - region.x0 + 1 + MARGIN * 2;
  const h = region.y1 - region.y0 + 1 + MARGIN * 2;
  const mask = makeCanvas(w, h);
  const maskContext = context2d(mask);
  const image = maskContext.createImageData(w, h);
  const { data } = image;
  for (let y = region.y0; y <= region.y1; y++) {
    for (let x = region.x0; x <= region.x1; x++) {
      if (labels[y * N + x] === region.id)
        data[((y - region.y0 + MARGIN) * w + x - region.x0 + MARGIN) * 4] = 1;
    }
  }
  // The grid is coarse, so the mask only tells the pieces apart: it reaches into the empty cuts around its region.
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let sum = 0;
      for (let v = -1; v < 2; v++)
        for (let u = -1; u < 2; u++) sum += data[((y + v) * w + x + u) * 4];
      data[(y * w + x) * 4 + 3] = Math.min(1, sum / 2) * 255;
    }
  }
  maskContext.putImageData(image, 0, 0);

  const k = picture.width / N;
  const flesh = makeCanvas(w * k, h * k);
  const fleshContext = context2d(flesh);
  fleshContext.drawImage(mask, 0, 0, flesh.width, flesh.height);
  fleshContext.globalCompositeOperation = "source-in";
  fleshContext.drawImage(picture, -(region.x0 - MARGIN) * k, -(region.y0 - MARGIN) * k);

  const piece = makeCanvas(flesh.width, flesh.height);
  const c = context2d(piece);
  const edge = Math.max(1.5, k * 0.8);
  for (const [dx, dy] of OUTLINE_OFFSETS) c.drawImage(flesh, dx * edge, dy * edge);
  c.globalCompositeOperation = "source-in";
  c.fillStyle = fruit.outline;
  c.fillRect(0, 0, piece.width, piece.height);
  c.globalCompositeOperation = "source-over";
  c.drawImage(flesh, 0, 0);
  freeCanvas(mask);
  freeCanvas(flesh);
  return piece;
}

function* makePieces(
  kind: Breakable,
  labels: Int16Array,
  regions: Region[],
  cuts: Point[][],
): Generator<void, Piece[]> {
  const { S, D } = view;
  const N = gridOf(kind.inside);
  const k = kind.inside.width / N / D;
  const parts: (Pick<Piece, "image" | "cx" | "cy" | "dx" | "dy"> & { region: Region })[] = [];
  const picture = cutPicture(kind, cuts);
  let isDone = false;
  try {
    yield;
    for (const region of regions) {
      const x = region.sumX / region.count;
      const y = region.sumY / region.count;
      parts.push({
        region,
        image: renderRegion(kind, picture, labels, region),
        cx: (x - region.x0 + MARGIN) * k,
        cy: (y - region.y0 + MARGIN) * k,
        dx: ((x - N / 2) * 3 * kind.radius) / N,
        dy: ((y - N / 2) * 3 * kind.radius) / N,
      });
      yield;
    }
    isDone = true;
  } finally {
    freeCanvas(picture);
    // Nobody waits for them any more.
    if (!isDone) for (const { image } of parts) freeCanvas(image);
  }
  const pair = parts.length === 2;
  return parts.map(({ region, image, cx, cy, dx, dy }, i) => {
    // Two halves move away from each other, more pieces move away from the center.
    const other = pair ? parts[1 - i] : { dx: 0, dy: 0 };
    const awayX = dx - other.dx;
    const awayY = dy - other.dy;
    const distance = Math.hypot(awayX, awayY) || 1;
    const share = region.count / regions[0].count;
    const speed = (pair ? 0.36 : rand(0.4, 0.56) + 0.14 * (1 - share)) * S;
    return {
      image,
      dx,
      dy,
      cx,
      cy,
      scale: 1,
      x: 0,
      y: 0,
      vx: (awayX / distance) * speed,
      vy: (awayY / distance) * speed * 0.8 - 0.2 * S,
      angle: 0,
      spin: pair ? (awayX < 0 ? -1 : 1) * rand(0.25, 0.45) : rand(-2.2, 2.2) * (1.2 - share),
      size: Math.max(image.width, image.height) / D,
    };
  });
}

/* ---------- Swelling, then bursting ---------- */

/** In fruit units. */
function strokeLines(
  c: Context,
  lines: Point[][],
  pens: [color: string, width: number][],
  ends: CanvasLineCap = "round",
): void {
  c.lineCap = ends;
  c.lineJoin = "round";
  c.beginPath();
  for (const line of lines) {
    c.moveTo(...line[0]);
    polyline(c, line.slice(1));
  }
  for (const [color, width] of pens) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
}

/**
 * Draws cuts while the finger makes them, straight on the screen, around 0,0. Only the parts that are on the fruit are
 * drawn: a mask that moves is slow.
 */
export function drawOpenCuts(kind: Breakable, paths: Point[][]): void {
  const copy = smallCopy(kind.whole);
  const visible: Point[][] = [];
  for (const path of paths) {
    let part: Point[] = [];
    for (const point of path) {
      if (!isOn(copy, point)) {
        part = [];
        continue;
      }
      part.push(point);
      if (part.length === 2) visible.push(part);
    }
  }
  if (!visible.length) return;
  g.save();
  g.scale(kind.radius / 100, kind.radius / 100);
  strokeLines(g, visible, slitPens(kind), "butt");
  g.restore();
}

function drawCuts(
  c: Context,
  size: number,
  lines: Point[][],
  fruit: Breakable,
  pens: [color: string, width: number][],
) {
  useFruitUnits(c, size);
  strokeLines(c, lines, pens);
  // Keep only what is on the fruit.
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "destination-in";
  c.drawImage(fruit.whole, 0, 0, size, size);
}

const slitPens = (fruit: Breakable): [string, number][] => [
  [fruit.outline, 9.5],
  ["#fffaf0", 7.2],
  [fruit.juice, 4],
];
const HALO_PENS = [42, 38, 34, 31, 28, 25, 22, 19, 16, 13, 11].map((width, i): [string, number] => [
  `rgba(255,${226 + i},${130 + i * 4},${(0.05 + i * 0.012).toFixed(3)})`,
  width,
]);
const CORE_PENS: [string, number][] = [
  ["#ffe9a0", 8.4],
  ["#fffdf0", 5],
];

/** Cracks spread in this many snaps. */
export const CRACK_STAGES = 5;

/**
 * Jagged cracks that start inside a picture and run to its edges, each point in order. `count` of them, of this
 * length, start around each place, given from left to right. The picture is 300 wide.
 */
export function crackLines(starts: number[], count: number, length: number): Point[][] {
  return starts.flatMap((from) => {
    const start: Point = [from + rand(-12, 12), rand(-14, 14)];
    const turn = rand(0, TAU);
    return Array.from({ length: count }, (_, i) => {
      const angle = turn + ((i + rand(-0.25, 0.25)) * TAU) / count;
      const line = [start];
      let side = pick([-1, 1]);
      let [x, y] = start;
      for (let done = 0; done < length;) {
        const stride = rand(7, 19);
        // Mostly zigzags.
        const direction = angle + side * rand(0.25, 0.95);
        if (Math.random() < 0.8) side = -side;
        x += Math.cos(direction) * stride;
        y += Math.sin(direction) * stride;
        done += stride;
        line.push([x, y]);
      }
      return line;
    });
  });
}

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
