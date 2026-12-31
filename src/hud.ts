import { Button } from "./buttons.ts";
import { type Fruit, renderInside } from "./fruits.ts";
import { goFullscreen } from "./platform.ts";
import { COUNTDOWN_BEAT, COUNT_INTERVAL, FRUITS_PER_ROUND, startRound } from "./round.ts";
import { drawStill, sizedSprite } from "./sprites.ts";
import { type Pointer, game } from "./state.ts";
import {
  type Circle,
  INK,
  RAINBOW,
  clamp,
  easeOutBack,
  ellipse,
  fillEllipse,
  type Context,
  context2d,
  makeCanvas,
} from "./util.ts";
import { g, isPortrait, view } from "./view.ts";

export function playButtonPlace(): Circle {
  const { W, H } = view;
  const home = game.phase === "home";
  if (isPortrait()) return { x: W / 2, y: H * (home ? 0.5 : 0.6), r: W * (home ? 0.2 : 0.15) };
  return {
    x: W / 2,
    y: H * (home ? 0.56 : 0.75),
    r: Math.min(H * 0.16, W * 0.12) * (home ? 1.35 : 1),
  };
}

export const playButton = new Button({
  place: () => (game.phase === "playing" ? null : playButtonPlace()),
  up: ["#a5e2b3", "#74c48b"],
  down: ["#86cc98", "#66b27d"],
  side: "#4a9463",
  symbol: (c, r, shadow = "#fff") => {
    c.lineWidth = r * 0.18;
    c.beginPath();
    c.moveTo(-r * 0.21, -r * 0.35);
    c.lineTo(r * 0.38, 0);
    c.lineTo(-r * 0.21, r * 0.35);
    c.closePath();
    c.strokeStyle = c.fillStyle = shadow;
    c.stroke();
    c.fill();
  },
  onRelease: () => void goFullscreen(),
  onPress: startRound,
});

function setNumberFont(c: Context, size: number): void {
  c.font = `${size}px Lilita, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
}

/** The outlines (with their width) and the fill (without) of a number, from back to front. */
type NumberLayers = [color: string, outline?: number][];

/**
 * Draws a digit centered on (x, 0), from an image painted once. Large text that changes size on every frame is
 * slow, and flashes as a dark square on some phones.
 */
function drawDigit(digit: string, x: number, size: number, layers: NumberLayers): void {
  drawStill(`digit ${digit} ${layers.join()}`, x, 0, size * 0.65, 1, (c) => {
    setNumberFont(c, size);
    for (const [color, outline] of layers) {
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = size * (outline ?? 0);
      if (outline) c.strokeText(digit, 0, 0);
      else c.fillText(digit, 0, 0);
    }
  });
}

export function drawCountdown(): void {
  if (game.phase !== "playing") return;
  const { W, H, S } = view;
  if (game.goFlash > 0) {
    const u = 1 - game.goFlash / 0.5;
    g.globalAlpha = 1 - u;
    g.strokeStyle = "#fffaf0";
    g.lineWidth = S * 0.09 * (1 - u);
    ellipse(g, W / 2, H * 0.5, S * (0.25 + u * 0.8), S * (0.25 + u * 0.8));
    g.stroke();
    g.globalAlpha = 1;
  }
  const digit = game.countdownDigit;
  if (!game.countdown || digit > 3) return;
  const age = clamp(COUNTDOWN_BEAT * digit - game.countdown, 0, COUNTDOWN_BEAT);
  const entrance = clamp(age / 0.32, 0, 1);
  const exit = clamp((age - (COUNTDOWN_BEAT - 0.18)) / 0.18, 0, 1);
  const wobble = Math.sin(age * 13) * Math.exp(-age * 4);
  const scale = (easeOutBack(entrance) + exit * 0.7) * (1 + 0.03 * Math.sin(age * 9));
  const size = S * 0.66;
  const color = ["#8fd3a0", "#f9d36b", "#f28b8b"][digit - 1];
  const halo = S * (0.3 + age * 0.55);
  g.save();
  g.translate(W / 2, H * 0.52);
  g.globalAlpha = 0.32 * (1 - age / COUNTDOWN_BEAT);
  fillEllipse(g, color, 0, 0, halo, halo);
  g.globalAlpha = 1 - exit;
  g.rotate((1 - entrance) * -0.5 + wobble * 0.16);
  g.scale(scale * (1 + wobble * 0.14), scale * (1 - wobble * 0.14));
  drawDigit(String(digit), 0, size, [["#fffaf0", 0.2], [INK, 0.1], [color]]);
  g.restore();
}

/** A cut fruit drawn at the size of the score board: shrinking the large ones makes jagged edges. */
function fruitIcon(fruit: Fruit, radius: number): HTMLCanvasElement {
  return sizedSprite(`${fruit.name} ${radius.toFixed(1)}`, () => renderInside(fruit, radius));
}

interface Board {
  /** Center of the first place. */
  left: number;
  top: number;
  perRow: number;
  stepX: number;
  stepY: number;
  size: number;
}

/** The empty places of the score board, from number `from`. All of them are in one image, cropped as they fill. */
function drawEmptyPlaces({ left, top, perRow, stepX, stepY, size }: Board, from: number): void {
  const { D } = view;
  const rows = FRUITS_PER_ROUND / perRow;
  const width = Math.round(stepX * D);
  const height = Math.round(stepY * D);
  const image = sizedSprite(`places ${width} ${height}`, () => {
    const canvas = makeCanvas(width * perRow, height * rows);
    const c = context2d(canvas);
    c.strokeStyle = "rgba(255,255,255,.8)";
    c.lineWidth = Math.max(2, size * 0.06) * D;
    for (let i = 0; i < FRUITS_PER_ROUND; i++) {
      const x = ((i % perRow) + 0.5) * width;
      const y = (Math.floor(i / perRow) + 0.5) * height;
      fillEllipse(c, "rgba(255,255,255,.35)", x, y, size * 0.4 * D, size * 0.4 * D);
      c.stroke();
    }
    return canvas;
  });
  const drawPart = (column: number, row: number, columns: number, count: number) =>
    g.drawImage(
      image,
      column * width,
      row * height,
      columns * width,
      count * height,
      left + (column - 0.5) * stepX,
      top + (row - 0.5) * stepY,
      columns * stepX,
      count * stepY,
    );
  const column = from % perRow;
  const row = Math.floor(from / perRow);
  if (column) drawPart(column, row, perRow - column, 1);
  const next = column ? row + 1 : row;
  if (next < rows) drawPart(0, next, perRow, rows - next);
}

/** The first `count` cut fruits of the score board, then its empty places. `pose` can move or enlarge a fruit. */
function drawBoard(
  board: Board,
  count: number,
  pose: (i: number) => { lift?: number; scale?: number },
): void {
  const { left, top, perRow, stepX, stepY, size } = board;
  const filled = Math.min(count, game.cuts.length, FRUITS_PER_ROUND);
  drawEmptyPlaces(board, filled);
  for (let i = 0; i < filled; i++) {
    const fruit = game.cuts[i];
    const { lift = 0, scale = 1 } = pose(i);
    const radius = (size * 0.56) / fruit.scale;
    const half = radius * 1.5 * scale;
    const x = left + (i % perRow) * stepX;
    const y = top + Math.floor(i / perRow) * stepY - lift;
    g.drawImage(fruitIcon(fruit, radius), x - half, y - half, half * 2, half * 2);
  }
}

function drawPlayingScore(): void {
  const { W, H } = view;
  const portrait = isPortrait();
  const perRow = portrait ? 10 : 20;
  const size = portrait ? W * 0.046 : Math.min(H * 0.056, W * 0.0215);
  const stepX = size * 1.2;
  const board = {
    left: W * (portrait ? 0.33 : 0.44) - ((perRow - 1) / 2) * stepX,
    top: portrait ? H * 0.04 + size * 0.6 : size * 0.9,
    perRow,
    stepX,
    stepY: size * (portrait ? 1.14 : 1.12),
    size,
  };
  drawBoard(board, game.score, (i) => ({
    lift: Math.abs(Math.sin(game.time * 9 - i * 0.5)) * size * 0.3 * game.joy,
  }));
}

function drawFinalScore(): void {
  const { W, H, S } = view;
  const portrait = isPortrait();
  const perRow = portrait ? 10 : 20;
  const size = portrait ? W * 0.074 : Math.min(H * 0.125, W * 0.041);
  const stepX = size * 1.14;
  const board = {
    left: W / 2 - ((perRow - 1) / 2) * stepX,
    top: H * (portrait ? 0.31 : 0.41),
    perRow,
    stepX,
    stepY: size * 1.2,
    size,
  };
  drawBoard(board, game.counted, (i) => {
    const age = game.phaseTime - 0.35 - i * COUNT_INTERVAL;
    return { scale: 1 + 0.35 * clamp(1 - age * 3, 0, 1) };
  });
  const px = S * (portrait ? 0.31 : 0.27);
  const age = game.phaseTime - 0.35 - (game.counted - 1) * COUNT_INTERVAL;
  const k = game.counted ? 1 + 0.18 * clamp(1 - age * 3.5, 0, 1) : 1;
  const text = String(game.counted);
  g.save();
  g.translate(W / 2, H * (portrait ? 0.2 : 0.17));
  g.scale(k, k);
  setNumberFont(g, px);
  const left = -g.measureText(text).width / 2;
  // Every outline first, so that none covers the digit next to it.
  for (const layers of [[[INK, 0.17]], [["#ffe6a0"]]] as NumberLayers[]) {
    Array.from(text).forEach((digit, i) => {
      const x = left + g.measureText(text.slice(0, i)).width + g.measureText(digit).width / 2;
      drawDigit(digit, x, px, layers);
    });
  }
  g.restore();
}

export function drawScore(): void {
  if (game.phase === "playing") drawPlayingScore();
  else if (game.phase === "results") drawFinalScore();
}

const TRAIL_TIME = 0.26;

/** The colored ribbon behind a finger: a rainbow during a streak. */
export function drawTrail({ trail, color }: Pointer): void {
  const T = game.time;
  while (trail.length && T - trail[0].time > TRAIL_TIME) trail.shift();
  if (trail.length < 2) return;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const core of [false, true]) {
    for (let i = 1; i < trail.length; i++) {
      const k = (i / trail.length) * (1 - (T - trail[i].time) / TRAIL_TIME);
      if (k <= 0) continue;
      const hue = game.streak >= 5 ? (color + Math.floor(i / 3)) % RAINBOW.length : color;
      g.strokeStyle = core ? "#fff" : RAINBOW[hue];
      g.lineWidth = (core ? 0.16 : 0.42) * view.R * k + 1;
      g.beginPath();
      g.moveTo(trail[i - 1].x, trail[i - 1].y);
      g.lineTo(trail[i].x, trail[i].y);
      g.stroke();
    }
  }
}
