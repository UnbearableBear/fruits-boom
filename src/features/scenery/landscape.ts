import { easeInOut } from "../../design/motion.ts";
import {
  DAY,
  NIGHT,
  type SceneryColors,
  type TreeColors,
  skyColors,
} from "../../design/scenery.ts";
import { g, isPortrait, view } from "../../engine/view.ts";
import {
  type Context,
  context2d,
  fillEllipse,
  freeCanvas,
  makeCanvas,
  polyline,
} from "../../lib/canvas.ts";
import { type Point } from "../../lib/geometry.ts";
import { TAU, rand } from "../../lib/math.ts";
import { game } from "../../world/state.ts";
import { drawClouds } from "./clouds.ts";

interface Layers {
  sky: HTMLCanvasElement;
  ground: HTMLCanvasElement;
}

let scenery: { day: Layers; night: Layers } | null = null;

function hillY(x: number, base: number, height: number, phase: number): number {
  return base - Math.sin((x / view.W) * Math.PI * 2.2 + phase) * height;
}

function drawHill(c: Context, base: number, height: number, phase: number, color: string): void {
  const { W, H } = view;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, H);
  for (let i = 0; i <= 40; i++) c.lineTo((W * i) / 40, hillY((W * i) / 40, base, height, phase));
  c.lineTo(W, H);
  c.fill();
}

type Blob = [x: number, y: number, r: number];

const FOLIAGE: Blob[] = [
  [0, -1.15, 0.5],
  [-0.42, -0.88, 0.36],
  [0.42, -0.9, 0.38],
  [0.02, -0.78, 0.4],
];
const FOLIAGE_LIGHT: Blob[] = [
  [-0.12, -1.3, 0.24],
  [0.3, -1.02, 0.18],
  [-0.46, -0.98, 0.17],
];

function drawTree(c: Context, x: number, y: number, size: number, colors: TreeColors): void {
  c.fillStyle = colors.trunk;
  c.beginPath();
  c.moveTo(x - size * 0.09, y);
  c.lineTo(x - size * 0.05, y - size * 0.8);
  c.lineTo(x + size * 0.05, y - size * 0.8);
  c.lineTo(x + size * 0.09, y);
  c.fill();
  for (const [dx, dy, r] of FOLIAGE)
    fillEllipse(c, colors.dark, x + dx * size, y + dy * size, r * size, r * size * 0.92);
  for (const [dx, dy, r] of FOLIAGE_LIGHT)
    fillEllipse(c, colors.light, x + dx * size, y + dy * size, r * size, r * size * 0.8);
}

function drawHouse(
  c: Context,
  x: number,
  y: number,
  size: number,
  colors: SceneryColors["house"],
): void {
  const shape = (color: string, points: Point[]) => {
    c.fillStyle = color;
    c.beginPath();
    polyline(
      c,
      points.map(([dx, dy]): Point => [x + dx * size, y + dy * size]),
    );
    c.closePath();
    c.fill();
  };
  const box = (color: string, left: number, top: number, right: number, bottom: number) =>
    shape(color, [
      [left, bottom],
      [left, top],
      [right, top],
      [right, bottom],
    ]);
  box(colors.wall, -0.62, -0.62, 0.62, 0);
  box(colors.shade, 0.2, -0.62, 0.62, 0);
  shape(colors.roof, [
    [-0.8, -0.58],
    [-0.42, -1.08],
    [0.42, -1.08],
    [0.8, -0.58],
  ]);
  shape(colors.roofShade, [
    [0.3, -1.08],
    [0.42, -1.08],
    [0.8, -0.58],
    [0.52, -0.58],
  ]);
  box(colors.wall, -0.3, -1.3, -0.14, -1.02);
  box(colors.door, -0.1, -0.42, 0.14, 0);
  for (const left of [-0.44, 0.32]) {
    box(colors.frame, left - 0.03, -0.47, left + 0.23, -0.18);
    box(colors.glass, left, -0.44, left + 0.2, -0.21);
  }
}

/** A canvas as wide as the screen, from `top` to the bottom. */
function screenCanvas(top: number, alpha: boolean): [HTMLCanvasElement, Context] {
  const layer = makeCanvas(view.W * view.D, (view.H - top) * view.D);
  const c = context2d(layer, { alpha });
  c.scale(view.D, view.D);
  c.translate(0, -top);
  return [layer, c];
}

/** The ground layer starts just above its tallest tree: the rest of the screen would only be empty pixels. */
function groundTop(): number {
  const { H, S } = view;
  return Math.max(0, Math.floor(Math.min(H * 0.84 - S * 0.46, H * 0.72 - S * 0.07)));
}

function paintSky(colors: SceneryColors): HTMLCanvasElement {
  const { W, H } = view;
  const [layer, c] = screenCanvas(0, false);
  const gradient = c.createLinearGradient(0, 0, 0, H);
  colors.sky.forEach((color, i) => gradient.addColorStop(i / (colors.sky.length - 1), color));
  c.fillStyle = gradient;
  c.fillRect(0, 0, W, H);
  if (colors === NIGHT) {
    for (let i = 0; i < 60; i++) {
      c.globalAlpha = rand(0.35, 0.9);
      fillEllipse(c, skyColors.star, rand(0, W), rand(0, H * 0.55), rand(0.8, 2), rand(0.8, 2));
    }
  }
  return layer;
}

/** Of the grass, for its size. */
const BLADE_WIDTH = 0.4;

function paintGround(colors: SceneryColors): HTMLCanvasElement {
  const { W, H, S } = view;
  const [layer, c] = screenCanvas(groundTop(), true);
  const size = S * 0.2;
  const groundY = (x: number) => hillY(x, H * 0.84, S * 0.035, 0.6);

  drawHill(c, H * 0.72, S * 0.06, 2.1, colors.farHill);
  drawHill(c, H * 0.78, S * 0.04, 4.4, colors.nearHill);

  const houseX = W * 0.17;
  const trees: Point[] = [
    [0.02, 1.15],
    [0.33, 0.72],
    [0.4, 0.92],
    [0.66, 0.8],
    [0.97, 1.2],
  ];
  trees.forEach(([u, scale], i) => {
    const x = W * u;
    const treeSize = size * scale;
    const tree = i % 2 ? colors.mauveTree : colors.greenTree;
    drawTree(c, x, groundY(x) + 4, treeSize, tree);
  });
  drawHouse(c, houseX, groundY(houseX) + 5, size * 1.02, colors.house);
  drawTree(c, W * 0.86, groundY(W * 0.86) + 4, size * 0.85, colors.mauveTree);
  drawHill(c, H * 0.84, S * 0.035, 0.6, colors.meadow);

  c.fillStyle = colors.fence;
  const fenceY = H * 0.885;
  const posts = Math.round(W / (S * 0.065));
  const gap = W / posts;
  c.fillRect(0, fenceY - S * 0.012, W, S * 0.012);
  c.fillRect(0, fenceY + S * 0.02, W, S * 0.012);
  for (let i = 0; i <= posts; i++) {
    const x = i * gap;
    c.beginPath();
    c.moveTo(x, fenceY + S * 0.05);
    c.lineTo(x, fenceY - S * 0.028);
    c.lineTo(x + gap * 0.24, fenceY - S * 0.045);
    c.lineTo(x + gap * 0.48, fenceY - S * 0.028);
    c.lineTo(x + gap * 0.48, fenceY + S * 0.05);
    c.fill();
  }

  drawHill(c, H * 0.95, S * 0.018, 3, colors.grass);
  const tufts = isPortrait() ? 14 : 26;
  const k = S * 0.011;
  for (let i = 0; i < tufts; i++) {
    const x = ((i + 0.5) * W) / tufts + (((i * 37) % 20) - 10);
    const y = H * (0.955 + ((i * 53) % 40) / 1000);
    if (i % 3 === 0) {
      for (let j = 0; j < 5; j++) {
        const a = (j * TAU) / 5;
        fillEllipse(
          c,
          colors.petals[i % 2],
          x + Math.cos(a) * k,
          y + Math.sin(a) * k,
          k * 0.75,
          k * 0.75,
        );
      }
      fillEllipse(c, colors.flowerCenter, x, y, k * 0.6, k * 0.6);
    } else {
      c.strokeStyle = colors.blade;
      c.lineWidth = k * BLADE_WIDTH;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x - k, y - k);
      c.lineTo(x - k * 0.2, y + k);
      c.lineTo(x + k * 0.2, y - k * 1.4);
      c.moveTo(x - k * 0.2, y + k);
      c.lineTo(x + k * 1.2, y - k * 0.8);
      c.stroke();
    }
  }
  return layer;
}

/** Repaints the scenery for the current screen size. */
export function buildScenery(): void {
  if (scenery) {
    for (const { sky, ground } of [scenery.day, scenery.night]) [sky, ground].forEach(freeCanvas);
  }
  scenery = {
    day: { sky: paintSky(DAY), ground: paintGround(DAY) },
    night: { sky: paintSky(NIGHT), ground: paintGround(NIGHT) },
  };
}

/** Draws the day, then the night over it as it falls. */
function drawLayer(layer: keyof Layers, top: number): void {
  if (!scenery) return;
  // It gets dark while the sun sets and the moon rises.
  const night = easeInOut(game.moon);
  // Once the night has fallen, it hides the day completely: no need to draw both.
  const isFullNight = night > 0.995;
  const paint = (image: HTMLCanvasElement) =>
    g.drawImage(image, 0, top, view.W, image.height / view.D);
  if (!isFullNight) {
    paint(scenery.day[layer]);
    if (layer === "sky") drawClouds();
  }
  if (night > 0.01) {
    g.globalAlpha = isFullNight ? 1 : night;
    paint(scenery.night[layer]);
    g.globalAlpha = 1;
  }
}

export function drawSky(): void {
  drawLayer("sky", 0);
}

export function drawGround(): void {
  drawLayer("ground", groundTop());
}
