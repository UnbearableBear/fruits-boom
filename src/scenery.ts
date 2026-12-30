import { addSprite } from "./effects.ts";
import { sfx } from "./audio.ts";
import { game } from "./state.ts";
import { heart, star } from "./sprites.ts";
import {
  type Context,
  INK,
  type Point,
  RAINBOW,
  TAU,
  clamp,
  context2d,
  fillEllipse,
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

/** An area of the scenery that reacts to a tap. */
interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Set for a tree, missing for the house. */
  tree?: TreeColors;
  lastTap: number;
}

let day: Layers;
let night: Layers;
let zones: Zone[] = [];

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

function screenCanvas(): [HTMLCanvasElement, Context] {
  const layer = makeCanvas(view.W * view.D, view.H * view.D);
  const c = context2d(layer);
  c.scale(view.D, view.D);
  return [layer, c];
}

function paintSky(palette: Palette): HTMLCanvasElement {
  const { W, H } = view;
  const [layer, c] = screenCanvas();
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
  const [layer, c] = screenCanvas();
  const size = S * 0.2;
  const groundY = (x: number) => hillY(x, H * 0.84, S * 0.035, 0.6);
  const addZone = (x: number, w: number, h: number, tree?: TreeColors) => {
    if (!palette.night) zones.push({ x, y: groundY(x), w, h, tree, lastTap: -9 });
  };

  drawHill(c, H * 0.72, S * 0.06, 2.1, palette.farHill);
  drawHill(c, H * 0.78, S * 0.04, 4.4, palette.nearHill);

  const houseX = W * 0.17;
  addZone(houseX, size * 0.8, size * 1.3);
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
    addZone(x, treeSize * 0.72, treeSize * 1.6, colors);
  });
  drawHouse(c, houseX, groundY(houseX) + 5, size * 1.02, palette.house);
  drawTree(c, W * 0.86, groundY(W * 0.86) + 4, size * 0.85, palette.mauveTree);
  addZone(W * 0.86, size * 0.6, size * 1.35, palette.mauveTree);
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
  zones = [];
  day = { sky: paintSky(DAY), ground: paintGround(DAY) };
  night = { sky: paintSky(NIGHT), ground: paintGround(NIGHT) };
}

function drawLayer(layer: keyof Layers): void {
  g.drawImage(day[layer], 0, 0, view.W, view.H);
  if (game.night > 0.01) {
    g.globalAlpha = game.night;
    g.drawImage(night[layer], 0, 0, view.W, view.H);
    g.globalAlpha = 1;
  }
}

export function drawSky(): void {
  g.drawImage(day.sky, 0, 0, view.W, view.H);
  drawClouds();
  if (game.night > 0.01) {
    g.globalAlpha = game.night;
    g.drawImage(night.sky, 0, 0, view.W, view.H);
    g.globalAlpha = 1;
  }
}

export function drawGround(): void {
  drawLayer("ground");
}

/* ---------- Clouds ---------- */

const CLOUD_TAP = 2.2;
let clouds: { x: number; y: number; scale: number; speed: number; tap: number }[] = [];

export function initClouds(): void {
  clouds = Array.from({ length: 4 }, () => ({
    x: rand(0, 1),
    y: rand(0.07, 0.38),
    scale: rand(0.7, 1.25),
    speed: rand(0.004, 0.01),
    tap: 0,
  }));
}

const cloudSize = (scale: number) => scale * view.S * 0.085;

function drawClouds(): void {
  for (const cloud of clouds) {
    const s = cloudSize(cloud.scale);
    const age = CLOUD_TAP - cloud.tap;
    const squash = cloud.tap > 0 ? Math.exp(-age * 4) * Math.cos(age * 20) * 0.25 : 0;
    g.save();
    g.translate(cloud.x * view.W, cloud.y * view.H);
    g.scale(1 + squash, 1 - squash);
    g.fillStyle = "#fffaf0";
    g.beginPath();
    g.arc(-s * 0.9, 0, s * 0.55, 0, TAU);
    g.arc(-s * 0.2, -s * 0.35, s * 0.75, 0, TAU);
    g.arc(s * 0.65, -s * 0.1, s * 0.62, 0, TAU);
    g.rect(-s * 0.9, 0, s * 1.6, s * 0.52);
    g.fill();
    if (cloud.tap > 0) {
      g.globalAlpha = clamp(cloud.tap * 3, 0, 1);
      fillEllipse(g, "#6f7fa8", -s * 0.3, -s * 0.08, s * 0.07, s * 0.1);
      fillEllipse(g, "#6f7fa8", s * 0.2, -s * 0.08, s * 0.07, s * 0.1);
      fillEllipse(g, "#f5b3cf", -s * 0.52, s * 0.1, s * 0.1, s * 0.06);
      fillEllipse(g, "#f5b3cf", s * 0.42, s * 0.1, s * 0.1, s * 0.06);
      g.strokeStyle = "#6f7fa8";
      g.lineWidth = s * 0.06;
      g.lineCap = "round";
      g.beginPath();
      g.arc(-s * 0.05, s * 0.08, s * 0.13, 0.2, Math.PI - 0.2);
      g.stroke();
    }
    g.restore();
  }
}

/* ---------- Sun and rainbow ---------- */

type SunAct = "sunglasses" | "sneeze" | "wink";
const SUN_ACTS: SunAct[] = ["sunglasses", "sneeze", "wink"];
const sun = { act: -1, time: 9, sneezed: false };
const SUN_INK = "#8a6048";

function sunPosition(): { x: number; y: number; r: number } {
  const { W, H } = view;
  if (isPortrait()) return { x: W - W * 0.19, y: W * 0.17 + H * 0.025, r: W * 0.095 };
  const r = Math.min(H * 0.105, W * 0.075);
  return { x: W - r * 2.2, y: r * 1.75, r };
}

function drawClosedEye(x: number): void {
  g.beginPath();
  g.arc(x, -6, 10, Math.PI * 1.1, Math.PI * 1.9);
  g.stroke();
}

function drawSunglasses(y: number): void {
  g.save();
  g.translate(0, y);
  g.fillStyle = INK;
  for (const x of [-22, 22]) {
    g.beginPath();
    g.moveTo(x - 20, -19);
    g.lineTo(x + 20, -19);
    g.quadraticCurveTo(x + 20, 9, x, 9);
    g.quadraticCurveTo(x - 20, 9, x - 20, -19);
    g.fill();
  }
  g.fillRect(-60, -19, 120, 6);
  g.fillStyle = "rgba(255,255,255,.45)";
  for (const x of [-28, 16]) {
    g.beginPath();
    polyline(g, [
      [x, -14],
      [x + 9, -14],
      [x + 1, 1],
      [x - 4, -3],
    ]);
    g.fill();
  }
  g.restore();
}

function drawSunFace(act: SunAct | null, joy: number): void {
  g.strokeStyle = SUN_INK;
  g.fillStyle = SUN_INK;
  g.lineWidth = 6;
  g.lineCap = "round";
  if (act === "sunglasses" || act === "wink") {
    if (act === "sunglasses") {
      drawSunglasses(Math.min(0, -70 + sun.time * 220));
    } else {
      drawClosedEye(-21);
      fillEllipse(g, SUN_INK, 21, -9, 7, 10);
    }
    g.beginPath();
    g.moveTo(-22, 14);
    g.quadraticCurveTo(0, 34, 22, 14);
    g.stroke();
    if (act === "wink") {
      g.beginPath();
      g.moveTo(-9, 24);
      g.lineTo(-9, 34);
      g.arc(0, 34, 9, Math.PI, 0, true);
      g.lineTo(9, 24);
      g.closePath();
      g.fillStyle = "#f08f9c";
      g.fill();
    }
    return;
  }
  for (const x of [-21, 21]) {
    if (joy > 0.3) drawClosedEye(x);
    else fillEllipse(g, SUN_INK, x, -9, 6, 9);
  }
  for (const x of [-38, 38]) fillEllipse(g, "rgba(240,130,110,.5)", x, 10, 10, 7);
  g.beginPath();
  if (game.disgust > 0) {
    g.arc(0, 34, 16, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
    return;
  }
  const mouth = 24 + 18 * joy;
  g.moveTo(-20, 10);
  g.quadraticCurveTo(0, 14, 20, 10);
  g.quadraticCurveTo(16, mouth, 0, mouth);
  g.quadraticCurveTo(-16, mouth, -20, 10);
  g.fillStyle = "#a8566a";
  g.fill();
}

export function drawSun(): void {
  const { x, y: baseY, r } = sunPosition();
  const T = game.time;
  const t = sun.time;
  const joy = clamp(game.sunJoy, 0, 1);
  const y = baseY - Math.abs(Math.sin(T * 4)) * r * 0.15 * joy;
  const act = t < 2.6 ? (SUN_ACTS[sun.act] ?? null) : null;
  g.save();
  g.translate(x, y);
  if (act === "sneeze") {
    const swell = 1 + (t < 0.7 ? (t / 0.7) * 0.22 : Math.max(0, 0.22 - (t - 0.7) * 1.2));
    g.scale(swell, swell);
  }
  if (act === "sunglasses") g.rotate(Math.sin(t * 9) * 0.12);
  g.save();
  g.rotate(T * 0.2 + (act === "wink" ? t * 4 : 0));
  g.fillStyle = game.night > 0.5 ? "#fdeec0" : "#f9c971";
  for (let i = 0; i < 10; i++) {
    g.rotate(TAU / 10);
    g.beginPath();
    g.moveTo(-r * 0.2, -r * 1.08);
    g.lineTo(0, -r * (1.42 + 0.14 * Math.sin(T * 2 + i * 2) * (0.4 + joy)));
    g.lineTo(r * 0.2, -r * 1.08);
    g.fill();
  }
  g.restore();
  fillEllipse(g, game.night > 0.5 ? "#fdf0c4" : "#fbdc85", 0, 0, r, r);
  g.scale(r / 62, r / 62);
  g.rotate(Math.sin(T * 4) * 0.08 * joy);
  drawSunFace(act, joy);
  g.restore();
}

function sneeze(): void {
  const { x, y, r } = sunPosition();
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

export function drawRainbow(): void {
  if (game.rainbow <= 0.01) return;
  const { W, H } = view;
  const portrait = isPortrait();
  const radius = portrait ? W * 0.74 : Math.min(W * 0.46, H * 0.98);
  const band = radius * 0.045;
  g.save();
  g.translate(W / 2, portrait ? H * 0.88 : H * 1.02);
  g.scale(1, portrait ? 1 : Math.min(1, (H * 0.84) / radius));
  g.lineWidth = band + 0.8;
  g.globalAlpha = 0.8;
  RAINBOW.forEach((color, i) => {
    g.strokeStyle = color;
    g.beginPath();
    g.arc(0, 0, radius - (i + 0.5) * band, Math.PI, Math.PI + Math.PI * game.rainbow);
    g.stroke();
  });
  g.restore();
}

/* ---------- Life and taps ---------- */

export function updateScenery(dt: number): void {
  sun.time += dt;
  if (SUN_ACTS[sun.act] === "sneeze" && sun.time > 0.7 && !sun.sneezed) {
    sun.sneezed = true;
    sneeze();
  }
  for (const cloud of clouds) {
    cloud.tap = Math.max(0, cloud.tap - dt);
    cloud.x += cloud.speed * dt;
    if (cloud.x > 1.2) cloud.x = -0.2;
  }
}

function tapSun(x: number, y: number): boolean {
  const p = sunPosition();
  if (Math.hypot(x - p.x, y - p.y) >= p.r * 1.5) return false;
  if (sun.time < 1) return true;
  sun.act = (sun.act + 1) % SUN_ACTS.length;
  sun.time = 0;
  sun.sneezed = false;
  [sfx.spring, sfx.sneeze, sfx.giggle][sun.act]();
  return true;
}

function tapCloud(x: number, y: number): boolean {
  const { W, H, S, R } = view;
  for (const cloud of clouds) {
    const size = cloudSize(cloud.scale);
    if (Math.abs(x - cloud.x * W) >= size * 1.6 || Math.abs(y - cloud.y * H) >= size * 1.2)
      continue;
    if (cloud.tap > 0) return true;
    cloud.tap = CLOUD_TAP;
    sfx.cloud();
    for (let k = 0; k < 14; k++) {
      game.particles.push({
        color: "#86c5e8",
        x: cloud.x * W + rand(-1.1, 1.1) * size,
        y: cloud.y * H + size * rand(0.5, 0.9),
        vx: 0,
        vy: rand(0.05, 0.25) * S,
        life: rand(0.7, 1.2),
        maxLife: 1.2,
        size: rand(0.035, 0.06) * R,
        gravity: 0.9 * S,
        drag: 0,
        angle: 0,
        spin: 0,
        behind: true,
      });
    }
    return true;
  }
  return false;
}

function tapZone(x: number, y: number): boolean {
  const { S, R } = view;
  const zone = zones.find((z) => Math.abs(x - z.x) < z.w && y > z.y - z.h && y < z.y);
  if (!zone) return false;
  if (game.time - zone.lastTap < 1.2) return true;
  zone.lastTap = game.time;
  const { tree } = zone;
  if (tree) {
    for (let k = 0; k < 9; k++) {
      game.particles.push({
        leaf: k % 2 ? tree.light : tree.dark,
        x: zone.x + rand(-0.7, 0.7) * zone.w,
        y: zone.y - zone.h * rand(0.5, 0.95),
        vx: rand(-0.06, 0.06) * S,
        vy: rand(0, 0.05) * S,
        life: rand(1.2, 2),
        maxLife: 2,
        size: rand(0.09, 0.14) * R,
        gravity: 0.12 * S,
        drag: 0.8,
        angle: rand(0, 6),
        spin: rand(-3, 3),
        behind: true,
      });
    }
    return true;
  }
  sfx.knock();
  for (let k = 0; k < 6; k++) {
    addSprite(heart(), zone.x - zone.w * 0.27, zone.y - zone.h * 0.98, {
      vx: rand(-0.03, 0.05) * S,
      vy: -rand(0.12, 0.26) * S,
      life: rand(1.2, 1.9),
      size: rand(0.3, 0.45) * R,
      gravity: -0.03 * S,
      drag: 0.4,
      spin: rand(-1, 1),
      behind: true,
    });
  }
  return true;
}

function tapGrass(x: number, y: number): void {
  const { H, S, R } = view;
  if (y <= H * 0.9) return;
  for (let k = 0; k < 6; k++) {
    addSprite(star(), x, H * 0.96, {
      vx: rand(-0.2, 0.2) * S,
      vy: -rand(0.25, 0.5) * S,
      life: 0.9,
      size: 0.32 * R,
      gravity: 0.8 * S,
      drag: 0.2,
      spin: rand(-5, 5),
      behind: true,
    });
  }
  sfx.flower();
}

/** Makes whatever is under the finger react: sun, cloud, house, tree or grass. */
export function tapScenery(x: number, y: number): void {
  if (tapSun(x, y) || tapCloud(x, y) || tapZone(x, y)) return;
  tapGrass(x, y);
}
