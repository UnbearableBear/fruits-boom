import { rottenColors } from "../../design/fruits.ts";
import { progress } from "../../design/motion.ts";
import { mudColors } from "../../design/pictures.ts";
import { type Sprite } from "../../engine/sprites.ts";
import { g, view } from "../../engine/view.ts";
import { context2d, ellipse, fillEllipse, makeCanvas } from "../../lib/canvas.ts";
import { segmentDistance } from "../../lib/geometry.ts";
import { TAU, clamp, rand } from "../../lib/math.ts";
import { hardness } from "../../world/difficulty.ts";
import { addDrops } from "../../world/particles.ts";
import { sfx } from "../../world/sounds.ts";
import { game } from "../../world/state.ts";

/** Painted once: they do not depend on the size of the screen. */
let mudSprites: Sprite[] = [];

export function buildMud(): void {
  mudSprites = [makeMud(), makeMud()];
}

function makeMud(): Sprite {
  const sprite = makeCanvas(400, 400);
  const c = context2d(sprite);
  c.translate(200, 185);
  const arms = Array.from({ length: 15 }, (_, i) => ({
    angle: (i * TAU) / 15 + rand(-0.12, 0.12),
    length: rand(95, 172),
    width: rand(12, 27),
  }));
  const blob = (color: string, grow: number) => {
    fillEllipse(c, color, 0, 0, 92 + grow, 84 + grow);
    for (const { angle, length, width } of arms) {
      c.save();
      c.rotate(angle);
      c.beginPath();
      c.moveTo(40, -34 - grow);
      c.quadraticCurveTo(length * 0.7, -width * 0.4 - grow, length, -width * 0.7 - grow);
      c.arc(length, 0, width * 0.8 + grow, -Math.PI / 2, Math.PI / 2);
      c.quadraticCurveTo(length * 0.7, width * 0.4 + grow, 40, 34 + grow);
      c.fill();
      c.restore();
    }
    [-46, 4, 50].forEach((x, i) => {
      c.beginPath();
      c.rect(x - 10 - grow, 40, 20 + grow * 2, 80 + i * 22);
      c.fill();
      ellipse(c, x, 120 + i * 22, 13 + grow, 16 + grow);
      c.fill();
    });
  };
  blob(mudColors.outline, 6);
  blob(mudColors.mud, 0);
  fillEllipse(c, mudColors.light, -26, -30, 34, 22, -0.5);
  fillEllipse(c, mudColors.dark, 34, 26, 20, 14);
  fillEllipse(c, mudColors.dark, -34, 34, 10, 8);
  fillEllipse(c, mudColors.shine, -44, -46, 12, 7, -0.6);
  return sprite;
}

/** Rotten fruit: mud splashes on the screen, then drips away or gets wiped with the finger. */
export function splashMud(x: number, y: number): void {
  const { W, H, S, R } = view;
  addDrops(x, y, rottenColors.juice, 22, 0.7 * S);
  sfx.yuck();
  game.sunJoy = 0;
  game.disgust = 2;
  game.mud.push({
    x,
    y,
    size: R * 5.2,
    life: 6,
    sprite: 0,
    time: 0,
  });
  for (let i = 0; i < (hardness() > 4 ? 4 : 3); i++) {
    game.mud.push({
      x: clamp(x + rand(-0.42, 0.42) * W, W * 0.08, W * 0.92),
      y: rand(0.2, 0.78) * H,
      size: R * rand(2.6, 4),
      life: rand(4.5, 6),
      sprite: i % 2,
      time: -rand(0.05, 0.25),
    });
  }
}

/** Mud disappears slowly, at the end of its life, in seconds. */
const FADE_TIME = 1.6;

let lastWipe = 0;

export function wipeMud(ax: number, ay: number, bx: number, by: number): void {
  const distance = Math.hypot(bx - ax, by - ay);
  for (const mud of game.mud) {
    if (mud.time <= 0.25 || segmentDistance(mud.x, mud.y, ax, ay, bx, by) >= mud.size * 0.36)
      continue;
    mud.life = Math.min(mud.life, 3.5) - distance / (view.R * 2.2);
    if (game.time - lastWipe > 0.16) {
      lastWipe = game.time;
      sfx.wipe();
    }
  }
}

export function updateStains(dt: number): void {
  for (const stain of game.mud) {
    stain.time += dt;
    if (stain.time > 0) stain.life -= dt;
  }
  game.mud = game.mud.filter((m) => m.life > 0);
}

export function drawMud(): void {
  for (const mud of game.mud) {
    if (mud.time < 0) continue;
    const size = mud.size * Math.min(1, 0.3 + mud.time * 8);
    g.save();
    g.globalAlpha = progress(mud.life, FADE_TIME) * 0.97;
    g.translate(mud.x, mud.y + mud.time * view.H * 0.012);
    g.drawImage(mudSprites[mud.sprite], -size / 2, -size / 2, size, size);
    g.restore();
  }
}
