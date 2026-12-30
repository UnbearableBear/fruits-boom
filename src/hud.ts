import type { Fruit } from "./fruits.ts";
import { COUNTDOWN_BEAT, COUNT_INTERVAL, FRUITS_PER_ROUND } from "./round.ts";
import { type Pointer, game } from "./state.ts";
import { INK, RAINBOW, clamp, easeOutBack, ellipse, fillEllipse } from "./util.ts";
import { g, isPortrait, view } from "./view.ts";

export function playButton(): { x: number; y: number; r: number } {
  const { W, H } = view;
  const home = game.phase === "home";
  if (isPortrait()) return { x: W / 2, y: H * (home ? 0.5 : 0.6), r: W * (home ? 0.2 : 0.15) };
  return {
    x: W / 2,
    y: H * (home ? 0.56 : 0.81),
    r: Math.min(H * 0.17, W * 0.12) * (home ? 1.35 : 1),
  };
}

export function drawPlayButton(): void {
  if (game.phase === "playing" || game.buttonTime <= 0) return;
  const { x, y, r } = playButton();
  const k =
    easeOutBack(clamp(game.buttonTime / 0.45, 0, 1)) * (1 + 0.045 * Math.sin(game.time * 3));
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  fillEllipse(g, "rgba(74,64,102,.35)", 0, r * 0.09, r * 1.05, r * 1.05);
  fillEllipse(g, "#fff", 0, 0, r * 1.02, r * 1.02);
  fillEllipse(g, "#6fbb86", 0, 0, r * 0.9, r * 0.9);
  fillEllipse(g, "#8fd3a0", 0, -r * 0.05, r * 0.86, r * 0.84);
  g.beginPath();
  g.moveTo(-r * 0.25, -r * 0.42);
  g.lineTo(r * 0.45, 0);
  g.lineTo(-r * 0.25, r * 0.42);
  g.closePath();
  g.lineJoin = "round";
  g.lineWidth = r * 0.2;
  g.strokeStyle = "#fff";
  g.stroke();
  g.fillStyle = "#fff";
  g.fill();
  g.restore();
}

function setNumberFont(size: number): void {
  g.font = `${size}px Lilita, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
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
  const text = String(digit);
  const halo = S * (0.3 + age * 0.55);
  g.save();
  g.translate(W / 2, H * 0.52);
  g.globalAlpha = 0.32 * (1 - age / COUNTDOWN_BEAT);
  fillEllipse(g, color, 0, 0, halo, halo);
  g.globalAlpha = 1 - exit;
  g.rotate((1 - entrance) * -0.5 + wobble * 0.16);
  g.scale(scale * (1 + wobble * 0.14), scale * (1 - wobble * 0.14));
  setNumberFont(size);
  g.lineWidth = size * 0.2;
  g.strokeStyle = "#fffaf0";
  g.strokeText(text, 0, 0);
  g.lineWidth = size * 0.1;
  g.strokeStyle = INK;
  g.strokeText(text, 0, 0);
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}

/** One place on the score board: a cut fruit, or an empty circle. */
function drawSlot(x: number, y: number, size: number, fruit: Fruit | undefined, scale = 1): void {
  if (fruit) {
    const s = (size * 1.12 * scale) / fruit.scale;
    g.drawImage(fruit.inside, x - s * 0.75, y - s * 0.75, s * 1.5, s * 1.5);
    return;
  }
  g.lineWidth = Math.max(2, size * 0.06);
  fillEllipse(g, "rgba(255,255,255,.35)", x, y, size * 0.4, size * 0.4);
  g.strokeStyle = "rgba(255,255,255,.8)";
  g.stroke();
}

function drawPlayingScore(): void {
  const { W, H } = view;
  const portrait = isPortrait();
  const perRow = portrait ? 10 : 20;
  const size = portrait ? W * 0.046 : Math.min(H * 0.056, W * 0.0215);
  const centerX = W * (portrait ? 0.33 : 0.44);
  const top = portrait ? H * 0.04 + size * 0.6 : size * 0.9;
  const rowHeight = size * (portrait ? 1.14 : 1.12);
  for (let i = 0; i < FRUITS_PER_ROUND; i++) {
    const hop =
      i < game.score ? Math.abs(Math.sin(game.time * 9 - i * 0.5)) * size * 0.3 * game.joy : 0;
    const x = centerX + ((i % perRow) - (perRow - 1) / 2) * size * 1.2;
    drawSlot(x, top + rowHeight * Math.floor(i / perRow) - hop, size, game.cuts[i]);
  }
}

function drawFinalScore(): void {
  const { W, H, S } = view;
  const portrait = isPortrait();
  const perRow = portrait ? 10 : 20;
  const size = portrait ? W * 0.074 : Math.min(H * 0.125, W * 0.041);
  const top = H * (portrait ? 0.31 : 0.41);
  for (let i = 0; i < FRUITS_PER_ROUND; i++) {
    const age = game.phaseTime - 0.35 - i * COUNT_INTERVAL;
    const x = W / 2 + ((i % perRow) - (perRow - 1) / 2) * size * 1.14;
    const y = top + Math.floor(i / perRow) * size * 1.2;
    if (i < game.counted) drawSlot(x, y, size, game.cuts[i], 1 + 0.35 * clamp(1 - age * 3, 0, 1));
    else drawSlot(x, y, size, undefined);
  }
  const px = S * (portrait ? 0.31 : 0.27);
  const age = game.phaseTime - 0.35 - (game.counted - 1) * COUNT_INTERVAL;
  const k = game.counted ? 1 + 0.18 * clamp(1 - age * 3.5, 0, 1) : 1;
  const text = String(game.counted);
  g.save();
  g.translate(W / 2, H * (portrait ? 0.2 : 0.17));
  g.scale(k, k);
  setNumberFont(px);
  g.lineWidth = px * 0.17;
  g.strokeStyle = INK;
  g.strokeText(text, 0, 0);
  g.fillStyle = "#ffe6a0";
  g.fillText(text, 0, 0);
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
