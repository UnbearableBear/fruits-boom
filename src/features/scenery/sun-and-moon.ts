import { duration, easeInOut } from "../../design/motion.ts";
import { skyColors } from "../../design/scenery.ts";
import { confettiLife, confettiSize, pen, skySize } from "../../design/sizes.ts";
import { SPARKLES } from "../../design/tokens.ts";
import { drawDisc, drawStill } from "../../engine/sprites.ts";
import { fitScreen, g, isPortrait, view } from "../../engine/view.ts";
import { type Context, fillEllipse } from "../../lib/canvas.ts";
import { type Circle, inCircle } from "../../lib/geometry.ts";
import { TAU, clamp } from "../../lib/math.ts";
import { addSprite } from "../../world/particles.ts";
import { sfx } from "../../world/sounds.ts";
import { game } from "../../world/state.ts";
import { star } from "../../world/stickers.ts";

/** The only thing in the scenery that reacts to a tap: the sun or the moon swells, then casts stars. */
const SWELL = duration.grand;
let castTime = 9;

/** Where the sun and the moon stand when they are up. */
function skySpot(): Circle {
  const { W, H } = view;
  const r = fitScreen(skySize);
  if (isPortrait()) return { x: W - r * 2, y: r * 1.8 + H * 0.025, r };
  return { x: W - r * 2.2, y: r * 1.75, r };
}

/** The sun or the moon, whichever is out. It sets and rises behind the hills. */
export function skyBody(): Circle & { isMoon: boolean } {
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
  c.lineWidth = pen.bold;
  c.lineCap = "round";
  for (const x of [-21, 21]) {
    if (joy > 0.3) drawClosedEye(c, x);
    else fillEllipse(c, ink, x, -9, 6, 9);
  }
  for (const x of [-38, 38]) fillEllipse(c, skyColors.cheeks, x, 10, 10, 7);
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
  c.fillStyle = skyColors.mouth;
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
      c.fillStyle = skyColors.ray;
      c.beginPath();
      c.moveTo(-r * 0.2, 0);
      c.lineTo(0, -longest);
      c.lineTo(r * 0.2, 0);
      c.fill();
    });
    g.restore();
  }
  g.restore();
  drawDisc(skyColors.sun, 0, 0, r);
}

function drawMoonDisc(r: number, joy: number): void {
  const glow = 1 + 0.04 * Math.sin(game.time * 2) * (0.4 + joy);
  drawDisc(skyColors.halo, 0, 0, r * 1.55 * glow);
  drawDisc(skyColors.haloInner, 0, 0, r * 1.27 * glow);
  drawStill("moon", 0, 0, r * 1.05, 1, (c) => paintMoon(c, r));
}

function paintMoon(c: Context, r: number): void {
  // A shaded edge, then the lit side.
  fillEllipse(c, skyColors.moonShade, 0, 0, r, r);
  c.save();
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();
  fillEllipse(c, skyColors.moon, -r * 0.16, -r * 0.1, r * 0.98, r * 0.98);
  c.restore();
  for (const [dx, dy, size] of [
    [-0.42, -0.62, 0.15],
    [0.12, -0.76, 0.09],
    [0.6, -0.42, 0.11],
    [-0.62, 0.5, 0.11],
    [0.46, 0.66, 0.14],
  ])
    fillEllipse(c, skyColors.crater, dx * r, dy * r, size * r, size * r * 0.88);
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
  drawStill(face, 0, 0, 52, r / 62, (c) =>
    paintSkyFace(c, step, isMoon ? skyColors.moonInk : skyColors.sunInk),
  );
  g.restore();
}

function castStars(): void {
  const { x, y, r } = skyBody();
  const { S, R } = view;
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    addSprite(star(SPARKLES[0]), x + Math.cos(a) * r, y + Math.sin(a) * r, {
      vx: Math.cos(a) * 0.5 * S,
      vy: Math.sin(a) * 0.5 * S,
      life: confettiLife.short[1],
      size: confettiSize.small[1] * R,
      gravity: 0.3 * S,
      drag: 1.2,
      spin: 4,
    });
  }
}

export function updateSkyBody(dt: number): void {
  const before = castTime;
  castTime += dt;
  if (before <= SWELL && castTime > SWELL) castStars();
}

export function overSkyBody(x: number, y: number): boolean {
  // Not once it is behind the hills.
  return y < view.H * 0.7 && inCircle(skyBody(), x, y, 1.5);
}

/** Returns true if the tap is on the sun or the moon, even while it is still reacting to the last one. */
export function tapSkyBody(x: number, y: number): boolean {
  if (!overSkyBody(x, y)) return false;
  if (castTime >= 1) {
    castTime = 0;
    sfx.castStars();
  }
  return true;
}
