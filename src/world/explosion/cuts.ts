import { lightColors } from "../../design/pictures.ts";
import { drawCentered } from "../../engine/sprites.ts";
import { g } from "../../engine/view.ts";
import { type Context, context2d, freeCanvas, makeCanvas, polyline } from "../../lib/canvas.ts";
import { alpha } from "../../lib/color.ts";
import { type Point } from "../../lib/geometry.ts";
import { TAU, pick, rand } from "../../lib/math.ts";
import { type Breakable, type CutPictures } from "../state.ts";
import { isOn, smallCopy, useFruitUnits } from "./grid.ts";

/* The lines along which things break: the cuts made by a finger, and the cracks. */

/** In fruit units. */
export function strokeLines(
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

/** Of the widest pen, in fruit units. */
const SLIT_WIDTH = 9.5;

/**
 * Draws cuts while the finger makes them, straight on the screen, around 0,0. Only the parts that are on the fruit over
 * their whole width are drawn: a mask that moves is slow.
 */
export function drawOpenCuts(kind: Breakable, paths: Point[][]): void {
  const copy = smallCopy(kind.whole);
  const visible: Point[][] = [];
  for (const path of paths) {
    let part: Point[] = [];
    path.forEach((point, i) => {
      const [x, y] = point;
      const [ax, ay] = path[Math.max(0, i - 1)];
      const [bx, by] = path[Math.min(path.length - 1, i + 1)];
      const k = SLIT_WIDTH / 2 / (Math.hypot(bx - ax, by - ay) || 1);
      const [dx, dy] = [(ay - by) * k, (bx - ax) * k];
      if (!isOn(copy, [x + dx, y + dy]) || !isOn(copy, [x - dx, y - dy])) {
        part = [];
        return;
      }
      part.push(point);
      if (part.length === 2) visible.push(part);
    });
  }
  if (!visible.length) return;
  g.save();
  g.scale(kind.radius / 100, kind.radius / 100);
  strokeLines(g, visible, slitPens(kind), "butt");
  g.restore();
}

/** Paints cuts on a square picture, which is made if needed. */
function paintLayer(
  canvas: HTMLCanvasElement | undefined,
  size: number,
  lines: Point[][],
  fruit: Breakable,
  pens: [color: string, width: number][],
): HTMLCanvasElement {
  const picture = canvas ?? makeCanvas(size, size);
  const { width } = picture;
  const c = context2d(picture);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-over";
  c.clearRect(0, 0, width, width);
  useFruitUnits(c, width);
  strokeLines(c, lines, pens);
  // Keep only what is on the fruit.
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "destination-in";
  c.drawImage(fruit.whole, 0, 0, width, width);
  return picture;
}

/** Paints the cuts of a fruit, then their light, one picture at a time. `open` is how wide they are, from 0 to 1. */
export function* paintCuts(
  pictures: CutPictures,
  fruit: Breakable,
  lines: Point[][],
  open = 1,
): Generator<void, void> {
  const sharp = Math.min(700, fruit.whole.width);
  const layer = (name: keyof CutPictures, size: number, pens: [string, number][]) => {
    const opened = pens.map(([color, width]): [string, number] => [color, width * open]);
    pictures[name] = paintLayer(pictures[name], size, lines, fruit, opened);
  };
  layer("slit", sharp, slitPens(fruit));
  yield;
  layer("core", sharp, CORE_PENS);
  yield;
  layer("halo", sharp / 2, HALO_PENS);
}

/** The light goes from 0 to 1, and beats with time. */
export function drawCutPictures(
  { slit, halo, core }: CutPictures,
  size: number,
  light: number,
  time: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 11 - 1.2);
  const alphaBefore = g.globalAlpha;
  if (slit) drawCentered(slit, size);
  g.globalAlpha = light * (0.62 + 0.38 * pulse);
  if (halo) drawCentered(halo, size);
  g.globalAlpha = light * (0.8 + 0.2 * pulse);
  if (core) drawCentered(core, size);
  g.globalAlpha = alphaBefore;
}

export function freeCuts(pictures: CutPictures): void {
  Object.values(pictures).forEach(freeCanvas);
}

/** Dark, for the light to stand out when it comes. */
const slitPens = (fruit: Breakable): [string, number][] => [
  [fruit.outline, SLIT_WIDTH],
  [fruit.juice, 4],
];
const HALO_PENS = [42, 38, 34, 31, 28, 25, 22, 19, 16, 13, 11].map((width, i): [string, number] => [
  alpha(lightColors.edge, 0.05 + i * 0.012),
  width,
]);
const CORE_PENS: [string, number][] = [
  [lightColors.edge, 8.4],
  [lightColors.core, 5],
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
