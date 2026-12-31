import { addSprite } from "./effects.ts";
import { sfx } from "./audio.ts";
import { game } from "./state.ts";
import { drawDisc, drawStill, sizedSprite, star } from "./sprites.ts";
import {
  type Circle,
  type Context,
  type Point,
  RAINBOW,
  TAU,
  clamp,
  context2d,
  easeInOut,
  fillEllipse,
  freeCanvas,
  inCircle,
  makeCanvas,
  polyline,
  rand,
} from "./util.ts";
import { g, isPortrait, view } from "./view.ts";

interface TreeColors {
  dark: string;
  light: string;
  trunk: string;
}

interface Palette {
  night: boolean;
  sky: string[];
  farHill: string;
  nearHill: string;
  greenTree: TreeColors;
  mauveTree: TreeColors;
  meadow: string;
  fence: string;
  grass: string;
  blade: string;
  petals: string[];
  flowerCenter: string;
  house: Record<"wall" | "shade" | "roof" | "roofShade" | "door" | "glass", string>;
}

const DAY: Palette = {
  night: false,
  sky: ["#a9d9f0", "#cfeaf3", "#fdf3df"],
  farHill: "#c9d3ea",
  nearHill: "#b9d9cf",
  greenTree: { dark: "#9ccfa2", light: "#b6dfb4", trunk: "#b3937c" },
  mauveTree: { dark: "#c3b0e2", light: "#d8c9ee", trunk: "#a88a7c" },
  meadow: "#b5dba0",
  fence: "#fff8ea",
  grass: "#a0cf90",
  blade: "#83bb7a",
  petals: ["#fffaf0", "#f5b3cf"],
  flowerCenter: "#f9cf7a",
  house: {
    wall: "#fdeccb",
    shade: "#f5dbb2",
    roof: "#e99a86",
    roofShade: "#d98775",
    door: "#8fb9d8",
    glass: "#bfe1ee",
  },
};

const NIGHT: Palette = {
  night: true,
  sky: ["#5a5c9e", "#9583bd", "#f3bfa9"],
  farHill: "#8f86bb",
  nearHill: "#7f86b0",
  greenTree: { dark: "#6d86a0", light: "#7c96aa", trunk: "#6e6080" },
  mauveTree: { dark: "#8c7bb4", light: "#9d8dc4", trunk: "#6e6080" },
  meadow: "#7393a0",
  fence: "#cfc4dc",
  grass: "#647f94",
  blade: "#567088",
  petals: ["#e6dcf0", "#d5a3c6"],
  flowerCenter: "#f3d59a",
  house: {
    wall: "#c9b3c4",
    shade: "#b59fb8",
    roof: "#a4708c",
    roofShade: "#935f80",
    door: "#6c76a8",
    glass: "#ffe2a0",
  },
};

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

function drawHouse(c: Context, x: number, y: number, size: number, colors: Palette["house"]): void {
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
    box("#fffaf0", left - 0.03, -0.47, left + 0.23, -0.18);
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

function paintSky(palette: Palette): HTMLCanvasElement {
  const { W, H } = view;
  const [layer, c] = screenCanvas(0, false);
  const gradient = c.createLinearGradient(0, 0, 0, H);
  palette.sky.forEach((color, i) => gradient.addColorStop(i / (palette.sky.length - 1), color));
  c.fillStyle = gradient;
  c.fillRect(0, 0, W, H);
  if (palette.night) {
    for (let i = 0; i < 60; i++) {
      c.globalAlpha = rand(0.35, 0.9);
      fillEllipse(c, "#fff6dc", rand(0, W), rand(0, H * 0.55), rand(0.8, 2), rand(0.8, 2));
    }
  }
  return layer;
}

function paintGround(palette: Palette): HTMLCanvasElement {
  const { W, H, S } = view;
  const [layer, c] = screenCanvas(groundTop(), true);
  const size = S * 0.2;
  const groundY = (x: number) => hillY(x, H * 0.84, S * 0.035, 0.6);

  drawHill(c, H * 0.72, S * 0.06, 2.1, palette.farHill);
  drawHill(c, H * 0.78, S * 0.04, 4.4, palette.nearHill);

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
    const colors = i % 2 ? palette.mauveTree : palette.greenTree;
    drawTree(c, x, groundY(x) + 4, treeSize, colors);
  });
  drawHouse(c, houseX, groundY(houseX) + 5, size * 1.02, palette.house);
  drawTree(c, W * 0.86, groundY(W * 0.86) + 4, size * 0.85, palette.mauveTree);
  drawHill(c, H * 0.84, S * 0.035, 0.6, palette.meadow);

  c.fillStyle = palette.fence;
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

  drawHill(c, H * 0.95, S * 0.018, 3, palette.grass);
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
          palette.petals[i % 2],
          x + Math.cos(a) * k,
          y + Math.sin(a) * k,
          k * 0.75,
          k * 0.75,
        );
      }
      fillEllipse(c, palette.flowerCenter, x, y, k * 0.6, k * 0.6);
    } else {
      c.strokeStyle = palette.blade;
      c.lineWidth = k * 0.4;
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

/** Once the night has fallen, it hides the day completely: no need to draw both. */
const isFullNight = () => game.night > 0.995;

/** Draws the day, then the night over it as it falls. */
function drawLayer(layer: keyof Layers, top: number): void {
  if (!scenery) return;
  const paint = (image: HTMLCanvasElement) =>
    g.drawImage(image, 0, top, view.W, image.height / view.D);
  if (!isFullNight()) {
    paint(scenery.day[layer]);
    if (layer === "sky") drawClouds();
  }
  if (game.night > 0.01) {
    g.globalAlpha = isFullNight() ? 1 : game.night;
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

/* ---------- Clouds ---------- */

let clouds: { x: number; y: number; scale: number; speed: number }[] = [];

export function initClouds(): void {
  clouds = Array.from({ length: 4 }, () => ({
    x: rand(0, 1),
    y: rand(0.07, 0.38),
    scale: rand(0.7, 1.25),
    speed: rand(0.004, 0.01),
  }));
}

function drawClouds(): void {
  for (const cloud of clouds) {
    const s = 1.25 * view.S * 0.085;
    g.save();
    g.translate(cloud.x * view.W, cloud.y * view.H);
    g.scale(cloud.scale / 1.25, cloud.scale / 1.25);
    drawStill("cloud", 0, 0, s * 1.5, 1, (c) => {
      c.fillStyle = "#fffaf0";
      c.beginPath();
      c.arc(-s * 0.9, 0, s * 0.55, 0, TAU);
      c.arc(-s * 0.2, -s * 0.35, s * 0.75, 0, TAU);
      c.arc(s * 0.65, -s * 0.1, s * 0.62, 0, TAU);
      c.rect(-s * 0.9, 0, s * 1.6, s * 0.52);
      c.fill();
    });
    g.restore();
  }
}

/* ---------- Sun, moon and rainbow ---------- */

/** The only thing in the scenery that reacts to a tap: the sun or the moon swells, then casts stars. */
const SWELL = 0.7;
let castTime = 9;
const SUN_INK = "#8a6048";
const MOON_INK = "#6a6296";

/** Where the sun and the moon stand when they are up. */
function skySpot(): Circle {
  const { W, H } = view;
  if (isPortrait()) {
    const r = Math.min(W * 0.095, H * 0.065);
    return { x: W - r * 2, y: r * 1.8 + H * 0.025, r };
  }
  const r = Math.min(H * 0.105, W * 0.075);
  return { x: W - r * 2.2, y: r * 1.75, r };
}

/** The sun or the moon, whichever is out. It sets and rises behind the hills. */
function skyBody(): Circle & { isMoon: boolean } {
  const { x, y, r } = skySpot();
  const isMoon = game.moon > 0.5;
  const height = easeInOut(Math.abs(game.moon - 0.5) * 2);
  const hidden = view.H * 0.8 + r * 1.6;
  return { x, y: hidden + (y - hidden) * height, r, isMoon };
}

function drawClosedEye(c: Context, x: number): void {
  c.beginPath();
  c.arc(x, -6, 10, Math.PI * 1.1, Math.PI * 1.9);
  c.stroke();
}

function paintSkyFace(c: Context, joy: number, ink: string): void {
  c.strokeStyle = ink;
  c.fillStyle = ink;
  c.lineWidth = 6;
  c.lineCap = "round";
  for (const x of [-21, 21]) {
    if (joy > 0.3) drawClosedEye(c, x);
    else fillEllipse(c, ink, x, -9, 6, 9);
  }
  for (const x of [-38, 38]) fillEllipse(c, "rgba(240,130,110,.5)", x, 10, 10, 7);
  c.beginPath();
  if (game.disgust > 0) {
    c.arc(0, 34, 16, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
    return;
  }
  const mouth = 24 + 18 * joy;
  c.moveTo(-20, 10);
  c.quadraticCurveTo(0, 14, 20, 10);
  c.quadraticCurveTo(16, mouth, 0, mouth);
  c.quadraticCurveTo(-16, mouth, -20, 10);
  c.fillStyle = "#a8566a";
  c.fill();
}

function drawSunDisc(r: number, joy: number): void {
  g.save();
  g.rotate(game.time * 0.2);
  const longest = r * 0.54;
  for (let i = 0; i < 10; i++) {
    g.rotate(TAU / 10);
    const length = r * (0.34 + 0.14 * Math.sin(game.time * 2 + i * 2) * (0.4 + joy));
    g.save();
    g.translate(0, -r * 1.08);
    g.scale(1, length / longest);
    drawStill("ray", 0, 0, longest, 1, (c) => {
      c.fillStyle = "#f9c971";
      c.beginPath();
      c.moveTo(-r * 0.2, 0);
      c.lineTo(0, -longest);
      c.lineTo(r * 0.2, 0);
      c.fill();
    });
    g.restore();
  }
  g.restore();
  drawDisc("#fbdc85", 0, 0, r);
}

function drawMoonDisc(r: number, joy: number): void {
  const glow = 1 + 0.04 * Math.sin(game.time * 2) * (0.4 + joy);
  drawDisc("rgba(255,246,220,.13)", 0, 0, r * 1.55 * glow);
  drawDisc("rgba(255,246,220,.2)", 0, 0, r * 1.27 * glow);
  drawStill("moon", 0, 0, r * 1.05, 1, (c) => paintMoon(c, r));
}

function paintMoon(c: Context, r: number): void {
  // A shaded edge, then the lit side.
  fillEllipse(c, "#d9d0ea", 0, 0, r, r);
  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();
  fillEllipse(c, "#fbf4e2", -r * 0.16, -r * 0.1, r * 0.98, r * 0.98);
  c.restore();
  for (const [dx, dy, size] of [
    [-0.42, -0.62, 0.15],
    [0.12, -0.76, 0.09],
    [0.6, -0.42, 0.11],
    [-0.62, 0.5, 0.11],
    [0.46, 0.66, 0.14],
  ])
    fillEllipse(c, "#e3d9e6", dx * r, dy * r, size * r, size * r * 0.88);
}

export function drawSunAndMoon(): void {
  const { x, y: baseY, r, isMoon } = skyBody();
  const T = game.time;
  const t = castTime;
  const joy = clamp(game.sunJoy, 0, 1);
  const y = baseY - Math.abs(Math.sin(T * 4)) * r * 0.15 * joy;
  g.save();
  g.translate(x, y);
  const swell = 1 + (t < SWELL ? (t / SWELL) * 0.22 : Math.max(0, 0.22 - (t - SWELL) * 1.2));
  g.scale(swell, swell);
  if (isMoon) drawMoonDisc(r, joy);
  else drawSunDisc(r, joy);
  g.scale(r / 62, r / 62);
  g.rotate(Math.sin(T * 4) * 0.08 * joy);
  // A few steps of joy are enough.
  const step = Math.round(joy * 8) / 8;
  const face = `sky face ${isMoon} ${step} ${game.disgust > 0}`;
  drawStill(face, 0, 0, 52, r / 62, (c) => paintSkyFace(c, step, isMoon ? MOON_INK : SUN_INK));
  g.restore();
}

function castStars(): void {
  const { x, y, r } = skyBody();
  const { S, R } = view;
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    addSprite(star("#f9dd88"), x + Math.cos(a) * r, y + Math.sin(a) * r, {
      vx: Math.cos(a) * 0.5 * S,
      vy: Math.sin(a) * 0.5 * S,
      life: 0.9,
      size: 0.34 * R,
      gravity: 0.3 * S,
      drag: 1.2,
      spin: 4,
    });
  }
}

/** Paints the rainbow, grown from 0 to 1, for a context in screen units. */
function paintRainbow(c: Context, grown: number): void {
  const { W, H } = view;
  const portrait = isPortrait();
  const radius = portrait ? W * 0.74 : Math.min(W * 0.46, H * 0.98);
  const band = radius * 0.045;
  c.save();
  c.translate(W / 2, portrait ? H * 0.88 : H * 1.02);
  c.scale(1, portrait ? 1 : Math.min(1, (H * 0.84) / radius));
  c.lineWidth = band + 0.8;
  c.globalAlpha = 0.8;
  RAINBOW.forEach((color, i) => {
    c.strokeStyle = color;
    c.beginPath();
    c.arc(0, 0, radius - (i + 0.5) * band, Math.PI, Math.PI + Math.PI * grown);
    c.stroke();
  });
  c.restore();
}

export function drawRainbow(): void {
  const { W, H, D } = view;
  if (game.rainbow <= 0.01) return;
  if (game.rainbow < 0.99) {
    paintRainbow(g, game.rainbow);
    return;
  }
  // Fully grown, it no longer moves. Its feet are behind the hills.
  const top = Math.floor(isPortrait() ? H * 0.88 - W * 0.75 : H * 0.17);
  const height = Math.ceil(H * 0.88) - top;
  const image = sizedSprite("rainbow", () => {
    const canvas = makeCanvas(W * D, height * D);
    const c = context2d(canvas);
    c.scale(D, D);
    c.translate(0, -top);
    paintRainbow(c, 1);
    return canvas;
  });
  g.drawImage(image, 0, top, image.width / D, image.height / D);
}

/* ---------- Life and taps ---------- */

export function updateScenery(dt: number): void {
  const before = castTime;
  castTime += dt;
  if (before <= SWELL && castTime > SWELL) castStars();
  for (const cloud of clouds) {
    cloud.x += cloud.speed * dt;
    if (cloud.x > 1.2) cloud.x = -0.2;
  }
}

export function overSkyBody(x: number, y: number): boolean {
  // Not once it is behind the hills.
  return y < view.H * 0.7 && inCircle(skyBody(), x, y, 1.5);
}

export function tapSkyBody(x: number, y: number): void {
  if (!overSkyBody(x, y) || castTime < 1) return;
  castTime = 0;
  sfx.castStars();
}
