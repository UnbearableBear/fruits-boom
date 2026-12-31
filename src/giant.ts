import { sfx } from "./audio.ts";
import { Button } from "./buttons.ts";
import { addDrops, addSprite, celebrate } from "./effects.ts";
import { drawFace } from "./faces.ts";
import { type Fruit, type FruitName, fruitNamed, renderFruit } from "./fruits.ts";
import { fallSpeed } from "./round.ts";
import { heart, juiceSplat, star } from "./sprites.ts";
import { type GiantFruit, type Piece, type Pointer, type Stroke, game } from "./state.ts";
import {
  type Circle,
  type Context,
  type Point,
  TAU,
  chordLength,
  clamp,
  context2d,
  easeInOut,
  easeOutBack,
  makeCanvas,
  pick,
  polyline,
  rand,
  simplify,
} from "./util.ts";
import { g, isPortrait, view } from "./view.ts";

/*
 * The giant fruit can be slashed freely, lifting the finger or not. An explosion button appears after the
 * first cut. Pressing it makes the whole fruit swell while light shines out of the cuts, then the pieces
 * drift apart, exactly along the strokes.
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
const SWELL_TIME = 1.15;
/** A stroke must run this far inside the fruit to count (its radius is 100). */
const MIN_STROKE = 25;
/** It leaves by itself if nobody touches it. */
const PATIENCE = 13;

let nextGiant = 0;

function giantRadius(name: FruitName): number {
  const { W, H } = view;
  return (
    (isPortrait() ? W * 0.35 : Math.min(H * 0.36, W * 0.25)) / (name === "pineapple" ? 1.15 : 1)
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

export function launchGiant(): void {
  const source = fruitNamed(ORDER[nextGiant++ % ORDER.length]);
  const kind = enlarge(source);
  game.giant = {
    kind,
    source,
    isSolid: solidTest(kind),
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
  const { giant, swelling } = game;
  if (giant) {
    giant.kind = enlarge(giant.source);
    giant.x = view.W / 2;
    giant.y = giantCenterY();
  }
  if (swelling) {
    swelling.x = view.W / 2;
    swelling.y = giantCenterY();
  }
}

function activeStrokes(): Stroke[] {
  return [...game.pointers.values()].flatMap((p) => p.stroke ?? []);
}

/** Adds the parts of the segment that are on the fruit. A part goes on from the last one if they touch. */
function addVisible(
  visible: Point[][],
  isSolid: GiantFruit["isSolid"],
  [ax, ay]: Point,
  [bx, by]: Point,
): void {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay));
  const last = visible.at(-1)?.at(-1);
  let part = last && last[0] === ax && last[1] === ay ? visible.at(-1) : undefined;
  let end: Point | null = null;
  for (let i = 0; i <= steps; i++) {
    const point: Point =
      i === steps ? [bx, by] : [ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps];
    if (isSolid(...point)) {
      if (!part) visible.push((part = [point]));
      end = point;
    } else {
      if (part && end) part.push(end);
      part = undefined;
      end = null;
    }
  }
  if (part && end) part.push(end);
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
  pointer.stroke ??= { points: [from], visible: [], inside: 0 };
  pointer.stroke.points.push(to);
  addVisible(pointer.stroke.visible, giant.isSolid, from, to);
  const inside = chordLength(giant.x, giant.y, radius, ax, ay, bx, by);
  if (!inside) return;
  pointer.stroke.inside += inside * k;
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
  if (isPortrait()) return { x: W / 2, y: H * 0.76, r: W * 0.17 };
  const { radius } = giant.kind;
  const margin = W / 2 - radius;
  return { x: W / 2 + radius + margin * 0.46, y: H * 0.54, r: Math.min(H * 0.18, margin * 0.33) };
}

function detonate(giant: GiantFruit): void {
  const strokes = [...giant.strokes, ...activeStrokes().filter((s) => s.inside >= MIN_STROKE)];
  if (!strokes.length) return;
  clearStrokes();
  strokes.sort((a, b) => b.inside - a.inside);
  startSwelling(
    giant,
    strokes.map((s) => s.points),
  );
}

/* ---------- Splitting the fruit along the strokes ---------- */

/** The split is computed on a grid of this size, which covers 300 x 300 fruit units. */
const GRID = 360;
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
function findRegions(c: Context): { labels: Int16Array; regions: Region[] } {
  const N = GRID;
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

/** Reads the shape of a fruit once, for `isSolid`. */
function solidTest(fruit: Fruit): GiantFruit["isSolid"] {
  const N = GRID;
  const c = context2d(makeCanvas(N, N), { willReadFrequently: true });
  c.drawImage(fruit.whole, 0, 0, N, N);
  const pixels = c.getImageData(0, 0, N, N).data;
  return (x, y) => {
    const col = Math.round(((x + 150) * N) / 300);
    const row = Math.round(((y + 150) * N) / 300);
    return col >= 0 && row >= 0 && col < N && row < N && pixels[(row * N + col) * 4 + 3] >= SOLID;
  };
}

/** Cuts a fruit along the strokes. Returns its regions and the short cuts added to reach the edge. */
function splitFruit({ kind: fruit, isSolid }: GiantFruit, lines: Point[][]) {
  const N = GRID;
  const c = context2d(makeCanvas(N, N), { willReadFrequently: true });
  c.drawImage(fruit.inside, 0, 0, N, N);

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
      if (isSolid(end[0] + ux * d, end[1] + uy * d)) continue;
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
  let result = findRegions(c);
  if (result.regions.length < 2) {
    // The stroke stayed in the middle: carry it through to the edges.
    const s = simplify(lines[0], 9);
    const n = s.length;
    extend(s[0], s[1], 300);
    extend(s[n - 1], s[n - 2], 300);
    result = findRegions(c);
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
function renderRegion(fruit: Fruit, labels: Int16Array, region: Region): HTMLCanvasElement {
  const w = region.x1 - region.x0 + 1 + MARGIN * 2;
  const h = region.y1 - region.y0 + 1 + MARGIN * 2;
  const mask = makeCanvas(w, h);
  const maskContext = context2d(mask);
  const image = maskContext.createImageData(w, h);
  const { data } = image;
  for (let y = region.y0; y <= region.y1; y++) {
    for (let x = region.x0; x <= region.x1; x++) {
      if (labels[y * GRID + x] === region.id)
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

  const k = fruit.inside.width / GRID;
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

function makePieces(giant: GiantFruit, labels: Int16Array, regions: Region[]): Piece[] {
  const { S, D } = view;
  const { kind } = giant;
  const k = kind.inside.width / GRID / D;
  const parts = regions.map((region) => {
    const x = region.sumX / region.count;
    const y = region.sumY / region.count;
    return {
      region,
      image: renderRegion(kind, labels, region),
      cx: (x - region.x0 + MARGIN) * k,
      cy: (y - region.y0 + MARGIN) * k,
      dx: ((x - GRID / 2) * 3 * kind.radius) / GRID,
      dy: ((y - GRID / 2) * 3 * kind.radius) / GRID,
    };
  });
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
      x: giant.x + dx,
      y: giant.y + dy,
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
  cap: CanvasLineCap = "round",
): void {
  c.lineCap = cap;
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
  fruit: Fruit,
  pens: [color: string, width: number][],
) {
  c.setTransform(size / 300, 0, 0, size / 300, size / 2, size / 2);
  strokeLines(c, lines, pens);
  // Keep only what is on the fruit.
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "destination-in";
  c.drawImage(fruit.whole, 0, 0, size, size);
}

const slitPens = (fruit: Fruit): [string, number][] => [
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

function startSwelling(giant: GiantFruit, strokes: Point[][]): void {
  const { labels, regions, extensions } = splitFruit(giant, strokes);
  const pieces = makePieces(giant, labels, regions);
  const lines = [...strokes, ...extensions];
  const layer = (pens: [string, number][]) => {
    const canvas = makeCanvas(700, 700);
    drawCuts(context2d(canvas), 700, lines, giant.kind, pens);
    return canvas;
  };
  game.giant = null;
  game.swelling = {
    giant,
    time: 0,
    progress: 0,
    scale: 1,
    x: giant.x,
    y: giant.y,
    shakeX: 0,
    shakeY: 0,
    radius: giant.kind.radius,
    lines,
    pieces,
    glow: { slit: layer(slitPens(giant.kind)), halo: layer(HALO_PENS), core: layer(CORE_PENS) },
    onBurst: () => burst(giant, strokes, pieces),
  };
  sfx.swell();
}

/** Between the explosion and the results, in seconds. */
const PAUSE_AFTER_BURST = 2;

function burst(giant: GiantFruit, strokes: Point[][], pieces: Piece[]): void {
  const { W, H, S, R } = view;
  const { x, y, kind, source } = giant;
  const count = pieces.length;
  game.pieces.push(...pieces);
  // Time to watch the pieces drift apart before the results.
  game.waitTime = -PAUSE_AFTER_BURST;
  game.score++;
  game.streak++;
  game.shake = 0.16;
  game.sunJoy = 3;
  sfx.explode(count);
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
  for (let i = 0; i < Math.min(5, 1 + count / 2); i++) {
    if (game.splats.length > 8) game.splats.shift();
    game.splats.push({
      image: juiceSplat(source.name),
      x: clamp(x + rand(-0.38, 0.38) * W, 0, W),
      y: rand(0.2, 0.8) * H,
      angle: rand(0, TAU),
      size: R * rand(2.4, 4.2),
      life: 3,
      time: -rand(0, 0.15),
    });
  }
  celebrate(Math.min(6, 2 + Math.floor(count / 4)), 0.4, "giant");
}

export function updateSwelling(dt: number): void {
  const { swelling } = game;
  if (!swelling) return;
  const { S, R } = view;
  const T = game.time;
  swelling.time += dt;
  const u = clamp(swelling.time / SWELL_TIME, 0, 1);
  swelling.progress = u;
  swelling.scale = 1 + 0.2 * easeInOut(u) + 0.012 * Math.sin(swelling.time * 15) * u;
  swelling.shakeX = Math.sin(T * 46) * R * 0.05 * u * u;
  swelling.shakeY = Math.cos(T * 51) * R * 0.04 * u * u;
  const k = swelling.scale;
  if (u > 0.2 && Math.random() < dt * 34) {
    const [px, py] = pick(pick(swelling.lines));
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
  game.swelling = null;
  for (const piece of swelling.pieces) {
    piece.scale = k;
    piece.x = swelling.x + piece.dx * k;
    piece.y = swelling.y + piece.dy * k;
  }
  swelling.onBurst();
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
  if (giant.strokes.length) {
    giant.buttonTime += dt;
  } else if (giant.time - giant.lastTouched > PATIENCE) {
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
  game.pieces = game.pieces.filter((p) => p.y < view.H + p.size);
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
    strokeLines(
      g,
      strokes.flatMap((s) => s.visible),
      slitPens(giant.kind),
      "butt",
    );
  }
  g.restore();
}

export function drawSwelling(): void {
  const { swelling } = game;
  if (!swelling) return;
  const { giant, glow, progress } = swelling;
  const size = swelling.radius * 3;
  const pulse = 0.5 + 0.5 * Math.sin(swelling.time * 11 - 1.2);
  const light = clamp(progress * 2.2, 0, 1);
  const drawLayer = (image: HTMLCanvasElement) =>
    g.drawImage(image, -size / 2, -size / 2, size, size);
  g.save();
  g.translate(swelling.x + swelling.shakeX, swelling.y + swelling.shakeY);
  g.scale(swelling.scale, swelling.scale);
  drawLayer(giant.kind.whole);
  drawFace(giant, progress > 0.55 ? "wow" : "laugh");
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

/** The explosion button fades in shortly after the first cut, in seconds. */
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
