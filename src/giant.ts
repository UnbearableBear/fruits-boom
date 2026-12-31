import { sfx } from "./audio.ts";
import { Button } from "./buttons.ts";
import { addDrops, addSprite, celebrate } from "./effects.ts";
import { drawFace } from "./faces.ts";
import { type Fruit, type FruitName, fruitNamed, renderFruit } from "./fruits.ts";
import { lengthInside, outlinePath } from "./outline.ts";
import { fallSpeed } from "./round.ts";
import { heart, star } from "./sprites.ts";
import {
  type Breakable,
  type GiantFruit,
  type Piece,
  type Pointer,
  type Stroke,
  type Swelling,
  game,
} from "./state.ts";
import {
  type Circle,
  type Context,
  type Point,
  TAU,
  clamp,
  context2d,
  easeInOut,
  easeOutBack,
  freeCanvas,
  makeCanvas,
  pick,
  polyline,
  rand,
  simplify,
} from "./util.ts";
import { g, isPortrait, view } from "./view.ts";

/*
 * The giant fruit can be slashed freely, lifting the finger or not. Pressing the explosion button
 * makes the whole fruit swell while light shines out of the cuts, then the pieces drift apart, exactly along the
 * strokes. Without any cut, the fruit cracks by itself, from the inside.
 */

const ORDER: FruitName[] = [
  "watermelon",
  "orange",
  "strawberry",
  "kiwi",
  "pineapple",
  "apple",
  "lemon",
];
const ENTRANCE_TIME = 0.7;
export const SWELL_TIME = 1.15;
/** A stroke must run this far inside the fruit to count (its radius is 100). */
const MIN_STROKE = 25;
/** It leaves by itself if nobody touches it. */
const PATIENCE = 13;

let nextGiant = 0;

function giantRadius(name: FruitName): number {
  const { W, H } = view;
  return (
    (isPortrait() ? Math.min(W * 0.35, H * 0.22) : Math.min(H * 0.36, W * 0.25)) /
    (name === "pineapple" ? 1.15 : 1)
  );
}

function giantCenterY(): number {
  return view.H * (isPortrait() ? 0.44 : 0.52);
}

function enlarge(source: Fruit): Fruit {
  const radius = giantRadius(source.name);
  return { ...source, ...renderFruit(source, radius), radius, faceScale: source.faceScale * 0.85 };
}

function clearStrokes(): void {
  for (const pointer of game.pointers.values()) pointer.stroke = null;
}

const nextSource = () => fruitNamed(ORDER[nextGiant % ORDER.length]);

/** Traces the giant fruit of this round before the countdown: it takes a moment on phones. */
export function prepareGiant(): void {
  outlinePath(nextSource());
}

export function launchGiant(): void {
  const source = nextSource();
  nextGiant++;
  const kind = enlarge(source);
  game.giant = {
    kind,
    source,
    x: view.W / 2,
    y: view.H + kind.radius * 1.6,
    angle: 0,
    blinkOffset: 0,
    blinkEvery: 3,
    time: 0,
    lastTouched: 0,
    lastSound: -1,
    strokes: [],
    buttonTime: 0,
    leaving: false,
    vy: 0,
  };
  clearStrokes();
  sfx.giantArrives();
}

/** Adapts the giant fruit to a new screen size. */
export function resizeGiant(): void {
  const { giant } = game;
  if (giant) {
    giant.kind = enlarge(giant.source);
    giant.x = view.W / 2;
    giant.y = giantCenterY();
  }
  // The others are a word of the title or flying fruits: their place and their shape change too much to go on.
  game.swellings = game.swellings.filter((swelling) => swelling.giant);
  for (const swelling of game.swellings) {
    swelling.x = view.W / 2;
    swelling.y = giantCenterY();
  }
}

function activeStrokes(): Stroke[] {
  return [...game.pointers.values()].flatMap((p) => p.stroke ?? []);
}

export function strokeGiant(
  pointer: Pointer,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): void {
  const { giant } = game;
  if (!giant || giant.time < ENTRANCE_TIME || giant.leaving) return;
  const { radius, juice } = giant.kind;
  const k = 100 / radius;
  const from: Point = [(ax - giant.x) * k, (ay - giant.y) * k];
  const to: Point = [(bx - giant.x) * k, (by - giant.y) * k];
  pointer.stroke ??= { points: [from], inside: 0 };
  pointer.stroke.points.push(to);
  const inside = lengthInside(giant.kind, from, to);
  if (!inside) return;
  pointer.stroke.inside += inside;
  giant.lastTouched = giant.time;
  if (game.time - giant.lastSound > 0.13) {
    giant.lastSound = game.time;
    sfx.slit();
    addDrops(bx, by, juice, 5, 0.5 * view.S);
  }
}

export function endStroke(pointer: Pointer): void {
  const { giant } = game;
  if (!giant || !pointer.stroke) return;
  if (pointer.stroke.inside >= MIN_STROKE) {
    giant.strokes.push(pointer.stroke);
  }
  pointer.stroke = null;
}

export function explosionButtonPlace(giant: GiantFruit): Circle {
  const { W, H } = view;
  if (isPortrait()) return { x: W / 2, y: H * 0.77, r: Math.min(W * 0.17, H * 0.085) };
  const { radius } = giant.kind;
  const margin = W / 2 - radius;
  return { x: W / 2 + radius + margin * 0.46, y: H * 0.54, r: Math.min(H * 0.18, margin * 0.33) };
}

/** The cracks of a giant fruit that explodes without any cut, prepared a little on each frame. */
let cracks: (Preparation & { kind: Fruit }) | null = null;

function dropCracks(): void {
  if (cracks?.ready) freeSwelling(cracks.ready);
  cracks = null;
}

function cracksOf(giant: GiantFruit): NonNullable<typeof cracks> {
  const { kind } = giant;
  // The fruit is painted again when the size of the screen changes.
  if (cracks?.kind !== kind) dropCracks();
  if (!cracks) {
    const lines = crackLines([-24, 24], 5, 165);
    const onBurst = ({ pieces }: Swelling) => burst(giant, lines, pieces);
    cracks = {
      kind,
      work: prepareSwelling(kind, giant, lines, CRACK_STAGES, onBurst),
      ready: null,
    };
  }
  return cracks;
}

function detonate(giant: GiantFruit): void {
  const strokes = [...giant.strokes, ...activeStrokes().filter((s) => s.inside >= MIN_STROKE)];
  clearStrokes();
  game.giant = null;
  if (!strokes.length) {
    startSwelling({ ...finish(cracksOf(giant)), giant, face: giant });
    cracks = null;
    return;
  }
  strokes.sort((a, b) => b.inside - a.inside);
  const lines = strokes.map((s) => s.points);
  const onBurst = ({ pieces }: Swelling) => burst(giant, lines, pieces);
  const work = prepareSwelling(giant.kind, giant, lines, 1, onBurst);
  startSwelling({ ...finish({ work, ready: null }), giant, face: giant });
}

/* ---------- Splitting the fruit along the strokes ---------- */

/** The split is computed on a grid of this size, which covers 300 x 300 fruit units. Small fruits need less detail. */
const gridOf = ({ inside }: Breakable) => (inside.width > 600 ? 360 : 180);
const SOLID = 110;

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

/** Cuts a fruit along the strokes. Returns its regions and the short cuts added to reach the edge. */
function splitFruit(fruit: Breakable, lines: Point[][]) {
  const N = gridOf(fruit);
  const c = context2d(makeCanvas(N, N), { willReadFrequently: true });
  c.drawImage(fruit.inside, 0, 0, N, N);
  const original = c.getImageData(0, 0, N, N).data;
  const isInside = (x: number, y: number) => {
    const col = Math.round(((x + 150) * N) / 300);
    const row = Math.round(((y + 150) * N) / 300);
    return col >= 0 && row >= 0 && col < N && row < N && original[(row * N + col) * 4 + 3] >= SOLID;
  };

  c.globalCompositeOperation = "destination-out";
  c.setTransform(N / 300, 0, 0, N / 300, N / 2, N / 2);
  c.lineWidth = 5;
  c.lineJoin = "round";
  c.lineCap = "round";
  const extensions: Point[][] = [];

  /** Extends the end of a stroke to the edge of the fruit, if it is within reach. */
  const extend = (end: Point, previous: Point, reach: number) => {
    const length = Math.hypot(end[0] - previous[0], end[1] - previous[1]) || 1;
    const ux = (end[0] - previous[0]) / length;
    const uy = (end[1] - previous[1]) / length;
    for (let d = 0; d <= reach; d += 1.5) {
      if (isInside(end[0] + ux * d, end[1] + uy * d)) continue;
      if (d === 0) return;
      const target: Point = [end[0] + ux * (d + 6), end[1] + uy * (d + 6)];
      extensions.push([end, target]);
      c.beginPath();
      polyline(c, [end, target]);
      c.stroke();
      return;
    }
  };

  // Only cut where the finger went. The thin skin left near the edge (under 14% of the radius) gives way.
  for (const line of lines) {
    c.beginPath();
    polyline(c, line);
    c.stroke();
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
    c.beginPath();
    polyline(c, crack);
    c.stroke();
    result = findRegions(c, N);
  }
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

/** Cuts the picture of one region out of the fruit, with smooth edges and an outline. */
function renderRegion(fruit: Breakable, labels: Int16Array, region: Region): HTMLCanvasElement {
  const N = gridOf(fruit);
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
  // Blur the red channel into the alpha channel.
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      let sum = 0;
      for (let v = -2; v < 3; v++)
        for (let u = -2; u < 3; u++) sum += data[((y + v) * w + x + u) * 4];
      data[(y * w + x) * 4 + 3] = clamp((sum / 25 - 0.5) * 2.4 + 0.5, 0, 1) * 255;
    }
  }
  maskContext.putImageData(image, 0, 0);

  const k = fruit.inside.width / N;
  const flesh = makeCanvas(w * k, h * k);
  const fleshContext = context2d(flesh);
  fleshContext.drawImage(mask, 0, 0, flesh.width, flesh.height);
  fleshContext.globalCompositeOperation = "source-in";
  fleshContext.drawImage(fruit.inside, -(region.x0 - MARGIN) * k, -(region.y0 - MARGIN) * k);

  const piece = makeCanvas(flesh.width, flesh.height);
  const c = context2d(piece);
  const edge = Math.max(1.5, k * 0.8);
  for (const [dx, dy] of OUTLINE_OFFSETS)
    c.drawImage(mask, dx * edge, dy * edge, piece.width, piece.height);
  c.globalCompositeOperation = "source-in";
  c.fillStyle = fruit.outline;
  c.fillRect(0, 0, piece.width, piece.height);
  c.globalCompositeOperation = "source-over";
  c.drawImage(flesh, 0, 0);
  return piece;
}

function* makePieces(
  kind: Breakable,
  center: { x: number; y: number },
  labels: Int16Array,
  regions: Region[],
): Generator<void, Piece[]> {
  const { S, D } = view;
  const N = gridOf(kind);
  const k = kind.inside.width / N / D;
  const parts: (Pick<Piece, "image" | "cx" | "cy" | "dx" | "dy"> & { region: Region })[] = [];
  for (const region of regions) {
    const x = region.sumX / region.count;
    const y = region.sumY / region.count;
    parts.push({
      region,
      image: renderRegion(kind, labels, region),
      cx: (x - region.x0 + MARGIN) * k,
      cy: (y - region.y0 + MARGIN) * k,
      dx: ((x - N / 2) * 3 * kind.radius) / N,
      dy: ((y - N / 2) * 3 * kind.radius) / N,
    });
    yield;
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
      x: center.x + dx,
      y: center.y + dy,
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
function strokeLines(c: Context, lines: Point[][], pens: [color: string, width: number][]): void {
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const [color, width] of pens) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (const line of lines) {
      c.moveTo(...line[0]);
      polyline(c, line.slice(1));
    }
    c.stroke();
  }
}

function drawCuts(
  c: Context,
  size: number,
  lines: Point[][],
  fruit: Breakable,
  pens: [color: string, width: number][],
) {
  c.setTransform(size / 300, 0, 0, size / 300, size / 2, size / 2);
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

export function freeSwelling({ stages }: Swelling): void {
  for (const stage of stages) Object.values(stage).forEach(freeCanvas);
}

/** How much of the lines shows at each stage. */
const shownAt = (stage: number, stages: number) => (stage + 1) / stages;

/**
 * Prepares something that will swell, with light coming out of its cuts, until it breaks along them. This is slow:
 * it stops many times on the way, so that it can be spread over several frames.
 */
export function* prepareSwelling(
  kind: Breakable,
  { x, y }: { x: number; y: number },
  strokes: Point[][],
  stages: number,
  onBurst: Swelling["onBurst"],
): Generator<void, Swelling> {
  const { labels, regions, extensions } = splitFruit(kind, strokes);
  yield;
  const pieces = yield* makePieces(kind, { x, y }, labels, regions);
  const images: Swelling["stages"] = [];
  const sharp = Math.min(700, kind.whole.width);
  for (let stage = 0; stage < stages; stage++) {
    const shown = shownAt(stage, stages);
    const last = stage === stages - 1;
    const lines = strokes.map((line) => line.slice(0, Math.max(2, Math.ceil(line.length * shown))));
    if (last) lines.push(...extensions);
    const layer = (size: number, pens: [string, number][]) => {
      const canvas = makeCanvas(size, size);
      // The cuts open little by little.
      const thin = pens.map(([color, width]): [string, number] => [
        color,
        width * (0.4 + 0.6 * shown),
      ]);
      drawCuts(context2d(canvas), size, lines, kind, thin);
      return canvas;
    };
    const slit = layer(sharp, slitPens(kind));
    yield;
    const halo = layer(stages > 1 ? sharp / 2 : sharp, HALO_PENS);
    yield;
    images.push({ slit, halo, core: layer(sharp, CORE_PENS) });
    yield;
  }
  return {
    kind,
    giant: null,
    face: null,
    duration: SWELL_TIME,
    shared: false,
    time: 0,
    progress: 0,
    scale: 1,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    shakeX: 0,
    shakeY: 0,
    radius: kind.radius,
    lines: [...strokes, ...extensions],
    pieces,
    stages: images,
    onBurst,
  };
}

/** An explosion prepared a little on each frame. */
export interface Preparation {
  work: Generator<void, Swelling>;
  ready: Swelling | null;
}

export function prepareMore(preparation: Preparation): void {
  if (preparation.ready) return;
  const { done, value } = preparation.work.next();
  if (done) preparation.ready = value;
}

/** Does all the work that is left. */
export function finish(preparation: Preparation): Swelling {
  while (!preparation.ready) prepareMore(preparation);
  return preparation.ready;
}

/** Starts any explosion: a giant fruit, a flying fruit or the title. */
export function startSwelling(swelling: Swelling): void {
  game.swellings.push(swelling);
  sfx.crackle(swelling.duration);
}

/** The stage of the cuts: they are all there well before the end. */
const stageOf = ({ progress, stages }: Swelling) =>
  Math.min(stages.length - 1, Math.floor((progress / 0.75) * stages.length));

/** Between the explosion and the results, in seconds. */
const PAUSE_AFTER_BURST = 2;

function burst(giant: GiantFruit, strokes: Point[][], pieces: Piece[]): void {
  const { S, R } = view;
  const { x, y, kind } = giant;
  const count = pieces.length;
  // Time to watch the pieces drift apart before the results.
  game.waitTime = -PAUSE_AFTER_BURST;
  game.score++;
  game.streak++;
  game.sunJoy = 3;
  for (const line of strokes.slice(0, 8)) {
    for (let i = 0; i < line.length; i += Math.max(1, Math.floor(line.length / 10))) {
      const [px, py] = line[i];
      if (Math.hypot(px, py) >= 100) continue;
      addDrops(x + (px * kind.radius) / 100, y + (py * kind.radius) / 100, kind.juice, 5, 0.6 * S);
    }
  }
  for (let i = 0; i < Math.min(30, 8 + count * 2); i++) {
    const angle = rand(0, TAU);
    const speed = rand(0.3, 1) * S;
    addSprite(i % 2 ? star() : heart(), x, y, {
      vx: Math.cos(angle) * speed * 0.7,
      vy: Math.sin(angle) * speed * 0.7 - 0.15 * S,
      life: rand(1.2, 2),
      size: rand(0.35, 0.6) * R,
      gravity: 0.35 * S,
      drag: 0.7,
      spin: rand(-6, 6),
    });
  }
  celebrate(Math.min(6, 2 + Math.floor(count / 4)), 0.4, "giant");
}

export function updateSwellings(dt: number): void {
  for (const swelling of game.swellings) updateSwelling(swelling, dt);
  game.swellings = game.swellings.filter((swelling) => swelling.progress < 1);
}

function updateSwelling(swelling: Swelling, dt: number): void {
  const { S, R } = view;
  const T = game.time;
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
  swelling.shakeX = Math.sin(T * 46) * R * 0.05 * u * u;
  swelling.shakeY = Math.cos(T * 51) * R * 0.04 * u * u;
  const k = swelling.scale;
  if (u > 0.2 && Math.random() < dt * 34) {
    const line = pick(swelling.lines);
    const shown = shownAt(stageOf(swelling), swelling.stages.length);
    const [px, py] = pick(line.slice(0, Math.ceil(line.length * shown)));
    if (Math.hypot(px, py) < 96) {
      const unit = (swelling.radius / 100) * k;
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
  if (!swelling.shared) freeSwelling(swelling);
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
  const quick = swelling.duration < SWELL_TIME;
  game.shake = Math.max(game.shake, quick ? 0.07 : 0.16);
  sfx.explode(quick);
  swelling.onBurst(swelling);
}

export function updateGiant(giant: GiantFruit, dt: number): void {
  const { H } = view;
  const { radius } = giant.kind;
  giant.time += dt;
  if (activeStrokes().length) giant.lastTouched = giant.time;
  if (giant.leaving) {
    giant.vy += fallSpeed() * dt;
    giant.y += giant.vy * dt;
    if (giant.y > H + radius * 2) {
      game.giant = null;
      game.streak = 0;
    }
    return;
  }
  const entrance = clamp(giant.time / ENTRANCE_TIME, 0, 1);
  const start = H + radius * 1.6;
  giant.y = start + (giantCenterY() - start) * easeOutBack(entrance);
  if (entrance < 1) return;
  giant.buttonTime += dt;
  if (giant.strokes.length) {
    dropCracks();
    return;
  }
  prepareMore(cracksOf(giant));
  if (giant.time - giant.lastTouched > PATIENCE) {
    dropCracks();
    giant.leaving = true;
    giant.vy = -0.2 * H;
  }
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

/* ---------- Drawing ---------- */

export function drawGiant(): void {
  const { giant } = game;
  if (!giant) return;
  const size = giant.kind.radius * 3;
  const active = activeStrokes();
  const strokes = [...giant.strokes, ...active];
  const breath = strokes.length ? 0 : 0.018 * Math.sin(game.time * 4);
  g.save();
  g.translate(giant.x, giant.y);
  g.scale(1 + breath, 1 - breath);
  g.drawImage(giant.kind.whole, -size / 2, -size / 2, size, size);
  drawFace(giant, strokes.length ? "laugh" : "smile");
  if (strokes.length) {
    // Straight on the screen: a separate image, new on every frame, flashes as a dark square on some phones.
    g.scale(size / 300, size / 300);
    g.clip(outlinePath(giant.kind));
    strokeLines(
      g,
      strokes.map((s) => s.points),
      slitPens(giant.kind),
    );
  }
  g.restore();
}

export function drawSwelling(swelling: Swelling): void {
  const { kind, face, progress } = swelling;
  const glow = swelling.stages[stageOf(swelling)];
  const size = swelling.radius * 3;
  const pulse = 0.5 + 0.5 * Math.sin(swelling.time * 11 - 1.2);
  const light = clamp(progress * 2.2, 0, 1);
  const drawLayer = (image: HTMLCanvasElement) =>
    g.drawImage(image, -size / 2, -size / 2, size, size);
  g.save();
  g.translate(swelling.x + swelling.shakeX, swelling.y + swelling.shakeY);
  g.rotate(swelling.angle);
  g.scale(swelling.scale, swelling.scale);
  drawLayer(kind.whole);
  if (face) drawFace(face, progress > 0.55 ? "wow" : "laugh");
  drawLayer(glow.slit);
  g.globalAlpha = light * (0.62 + 0.38 * pulse);
  drawLayer(glow.halo);
  g.globalAlpha = light * (0.8 + 0.2 * pulse);
  drawLayer(glow.core);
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

function starPath(
  c: Context,
  radius: number,
  points: number,
  inner: number,
  rotation: number,
): void {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = rotation + (i * Math.PI) / points;
    const r = i % 2 ? radius * inner : radius * (1 + 0.16 * Math.sin(i * 2.7));
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
}

const EXPLOSION: [color: string, size: number, points: number, inner: number, rotation: number][] =
  [
    ["#ee5f55", 0.6, 11, 0.6, 0.2],
    ["#fb9a3c", 0.45, 11, 0.6, 0.42],
    ["#ffd84d", 0.32, 9, 0.58, 0.1],
    ["#fffdf0", 0.18, 8, 0.6, 0.3],
  ];

/** The explosion button fades in shortly after the giant fruit has arrived, in seconds. */
const BUTTON_DELAY = 0.12;
const BUTTON_FADE = 0.45;

export const explosionButton = new Button({
  place: () => {
    const { giant } = game;
    return giant && !giant.leaving && giant.buttonTime > BUTTON_DELAY
      ? explosionButtonPlace(giant)
      : null;
  },
  opacity: () => clamp(((game.giant?.buttonTime ?? 0) - BUTTON_DELAY) / BUTTON_FADE, 0, 1),
  up: ["#c3cefa", "#93a5e8"],
  down: ["#a5b3ec", "#8394d9"],
  side: "#6070b8",
  symbol: (c, r, shadow) => {
    EXPLOSION.forEach(([color, size, points, inner, rotation], i) => {
      starPath(c, r * size, points, inner, rotation);
      if (i === 0) {
        c.lineWidth = r * 0.1;
        c.strokeStyle = shadow ?? "#fff";
        c.stroke();
      }
      c.fillStyle = shadow ?? color;
      c.fill();
    });
  },
  onPress: () => {
    if (game.giant) detonate(game.giant);
  },
});
