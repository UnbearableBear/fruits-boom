import { color } from "../../design/tokens.ts";
import { view } from "../../engine/view.ts";
import { type Context, context2d, freeCanvas, makeCanvas } from "../../lib/canvas.ts";
import { type Point, simplify } from "../../lib/geometry.ts";
import { rand } from "../../lib/math.ts";
import { strokeLines } from "./cuts.ts";
import { SOLID, gridOf, isOn, smallCopy, useFruitUnits } from "./grid.ts";
import { type Breakable, type Piece } from "../state.ts";

/* Splits a picture along its cuts, into pieces that fly apart. */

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

/** Opens these lines in a picture: the gaps between the pieces. */
/** Any solid color does it: it erases. */
const cutOut = (c: Context, lines: Point[][]) => strokeLines(c, lines, [[color.ink, CUT_WIDTH]]);

/** Cuts a fruit along the strokes. Returns its regions and the short cuts added to reach the edge. */
export function splitFruit(fruit: Breakable, lines: Point[][]) {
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

export function* makePieces(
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
