import { Button } from "./buttons.ts";
import { goFullscreen } from "./platform.ts";
import { COUNTDOWN_BEAT, startRound } from "./round.ts";
import { drawStill } from "./sprites.ts";
import { type Pointer, game } from "./state.ts";
import {
  type Circle,
  INK,
  RAINBOW,
  TAU,
  clamp,
  easeOutBack,
  ellipse,
  fillEllipse,
} from "./util.ts";
import { g, isPortrait, isWide, view } from "./view.ts";

export function playButtonPlace(): Circle {
  const { W, H } = view;
  if (game.phase === "home") {
    // In proportion with the title, whatever the shape of the screen.
    if (isWide()) return { x: W / 2, y: H * 0.6, r: Math.min(H * 0.19, W * 0.095) };
    return { x: W / 2, y: H * 0.7, r: Math.min(W * 0.2, H * 0.105) };
  }
  if (isPortrait()) return { x: W / 2, y: H * 0.66, r: Math.min(W * 0.15, H * 0.085) };
  return { x: W / 2, y: H * 0.75, r: Math.min(H * 0.16, W * 0.1) };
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

/**
 * Draws a digit centered on 0,0, from an image painted once. Large text that changes size on every frame is slow,
 * and flashes as a dark square on some phones.
 */
function drawDigit(digit: string, size: number, color: string): void {
  drawStill(`digit ${digit}`, 0, 0, size * 0.65, 1, (c) => {
    c.font = `${size}px Lilita, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    for (const [outline, width] of [
      ["#fffaf0", 0.2],
      [INK, 0.1],
    ] as const) {
      c.strokeStyle = outline;
      c.lineWidth = size * width;
      c.strokeText(digit, 0, 0);
    }
    c.fillStyle = color;
    c.fillText(digit, 0, 0);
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
  drawDigit(String(digit), size, color);
  g.restore();
}

const TRAIL_TIME = 0.26;

/** On a curve through four points, between the second and the third (Catmull-Rom). */
const curve = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** The colored ribbon behind a finger: a rainbow during a streak. One curve, that gets thinner little by little. */
export function drawTrail({ trail, color, trailTime = TRAIL_TIME }: Pointer): void {
  const T = game.time;
  while (trail.length && T - trail[0].time > trailTime) trail.shift();
  if (trail.length < 2) return;
  const last = trail.length - 1;
  const widthAt = (i: number) => (i / trail.length) * (1 - (T - trail[i].time) / trailTime);
  const spots: { x: number; y: number; k: number; hue: number }[] = [];
  for (let i = 1; i <= last; i++) {
    const [a, b, c, d] = [
      trail[Math.max(0, i - 2)],
      trail[i - 1],
      trail[i],
      trail[Math.min(last, i + 1)],
    ];
    const steps = clamp(Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / (view.R * 0.06)), 1, 12);
    const hue = game.streak >= 5 ? (color + Math.floor(i / 3)) % RAINBOW.length : color;
    for (let n = i === 1 ? 0 : 1; n <= steps; n++) {
      const t = n / steps;
      spots.push({
        x: curve(a.x, b.x, c.x, d.x, t),
        y: curve(a.y, b.y, c.y, d.y, t),
        k: Math.max(0, widthAt(i - 1) * (1 - t) + widthAt(i) * t),
        hue,
      });
    }
  }
  for (const core of [false, true]) {
    const radiusOf = (k: number) => ((core ? 0.16 : 0.42) * view.R * k + 1) / 2;
    g.beginPath();
    spots.forEach(({ x, y, k, hue }, i) => {
      const r = radiusOf(k);
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, TAU);
      const next = spots[i + 1];
      if (next) {
        // The sides of the ribbon, always in the direction of the circles: where shapes overlap, they add up.
        const length = Math.hypot(next.x - x, next.y - y) || 1;
        const [nx, ny] = [(next.y - y) / length, (x - next.x) / length];
        const r2 = radiusOf(next.k);
        g.moveTo(x + nx * r, y + ny * r);
        g.lineTo(next.x + nx * r2, next.y + ny * r2);
        g.lineTo(next.x - nx * r2, next.y - ny * r2);
        g.lineTo(x - nx * r, y - ny * r);
        g.closePath();
      }
      if (next && (core || next.hue === hue)) return;
      g.fillStyle = core ? "#fff" : RAINBOW[hue];
      g.fill();
      g.beginPath();
    });
  }
}
