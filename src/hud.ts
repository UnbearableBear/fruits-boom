import { Button } from "./buttons.ts";
import { goFullscreen } from "./platform.ts";
import { COUNTDOWN_BEAT, startRound } from "./round.ts";
import { drawStill } from "./sprites.ts";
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
