import { easeOut } from "../design/motion.ts";
import { fireworkColors } from "../design/pictures.ts";
import { drawDisc, drawStill, sizedSprite } from "../engine/sprites.ts";
import { g, view } from "../engine/view.ts";
import { fillEllipse } from "../lib/canvas.ts";
import { mixColors } from "../lib/color.ts";
import { type Point } from "../lib/geometry.ts";
import { TAU, clamp, rand } from "../lib/math.ts";
import { prizeDots } from "./prizes.ts";
import { sfx } from "./sounds.ts";
import { type Firework, type FireworkShape, type Prize, type Rocket, game } from "./state.ts";

/* ---------- Fireworks: thin, and always behind the scenery ---------- */

/** From the ground to the explosion, then the longest time until the last spark is gone. In seconds. */
export const FLIGHT_TIME = 1.2;
export const LONGEST_LIFE = 4.4;

/** How far a spark has gone after some time, for a speed of 1: the air slows it down. */
const reach = (drag: number, t: number) => (1 - Math.exp(-drag * t)) / drag;

/** How low it has fallen by then. */
const fall = ({ drag, gravity }: Pick<Firework, "drag" | "gravity">, t: number) =>
  ((gravity * (t - reach(drag, t))) / drag) * 1.6;

/** Where a spark is after some time. */
export const sparkPlace = (
  firework: Firework,
  { vx, vy }: Firework["sparks"][number],
  t: number,
): Point => [
  firework.x + vx * reach(firework.drag, t),
  firework.y + vy * reach(firework.drag, t) + fall(firework, t),
];

/** When the comets of a cluster burst, and when the sparks of the others start to change. In seconds. */
const BURST_TIME = 1;
const CHANGE_TIME = 0.9;

/** How the sparks of each shape move and look. */
interface Style {
  /** How long the lines are, in seconds of flight. */
  trail: number;
  /** Sparks slow down and fall gently, or they would turn too fast. */
  drag: number;
  gravity: number;
  /** The shortest and the longest, in seconds. */
  life: readonly [number, number];
  /** How much white there is in the colors, to shine in the night. */
  light: number;
  isBold: boolean;
  effect?: Firework["effect"];
  /** When it starts to crackle, in seconds. */
  crackle?: number;
}

const PLAIN: Style = {
  trail: 0.4,
  drag: 1.3,
  gravity: 0.025,
  life: [2.9, 3.4],
  light: 0.38,
  isBold: false,
};

/** It opens, then floats. Its lines are short, so that it stays sharp. */
const PICTURE: Style = {
  ...PLAIN,
  trail: 0.09,
  drag: 2.4,
  life: [LONGEST_LIFE, LONGEST_LIFE],
  light: 0.12,
  isBold: true,
};

const STYLES: Record<FireworkShape, Style> = {
  peony: PLAIN,
  double: { ...PLAIN, trail: 0.34 },
  saturn: { ...PLAIN, trail: 0.34 },
  palm: { ...PLAIN, trail: 0.5 },
  willow: {
    ...PLAIN,
    trail: 0.5,
    drag: 0.6,
    gravity: 0.035,
    life: [LONGEST_LIFE, LONGEST_LIFE],
    crackle: 0.5,
  },
  chameleon: { ...PLAIN, effect: "chameleon" },
  // Dots more than lines.
  glitter: { ...PLAIN, trail: 0.12, effect: "glitter", crackle: CHANGE_TIME },
  cluster: {
    ...PLAIN,
    trail: 0.5,
    life: [BURST_TIME * 1.5, BURST_TIME * 1.5],
    crackle: BURST_TIME,
  },
  daisy: PICTURE,
  cosmos: PICTURE,
  dahlia: PICTURE,
  heart: PICTURE,
};

type Spark = Firework["sparks"][number];

const makeSpark = (vx: number, vy: number, color: number): Spark => ({
  vx,
  vy,
  color,
  phase: rand(0, TAU),
});

const sparkAt = (angle: number, speed: number, color: number): Spark =>
  makeSpark(Math.cos(angle) * speed, Math.sin(angle) * speed, color);

/** A little firework at the end of each comet: a ring, and a smaller one of the other color inside. */
function addBursts(parent: Firework): void {
  const { S } = view;
  const drag = 2;
  parent.sparks.forEach((spark, comet) => {
    const delay = BURST_TIME + rand(0, 0.5);
    const [x, y] = sparkPlace(parent, spark, delay);
    const turn = rand(0, TAU);
    const burst = (count: number, radius: number, color: number) =>
      Array.from({ length: count }, (_, i) =>
        sparkAt(turn + (i / count) * TAU, radius * S * drag * rand(0.93, 1.07), color),
      );
    game.fireworks.push({
      ...parent,
      x,
      y,
      time: -delay,
      duration: rand(1.9, 2.3),
      flash: 0.45,
      sparks: [...burst(15, 0.105, comet % 2), ...burst(8, 0.05, 1 - (comet % 2))],
      drag,
      trail: 0.25,
    });
  });
}

const isPrize = (shape: FireworkShape): shape is Prize => shape in prizeDots;

/** Opens a firework: dozens of fine lines that spread, fall and twinkle. */
function openFirework({ endX, endY, shape, size, colors }: Rocket): void {
  const { S } = view;
  const { trail, drag, gravity, life, light, isBold, effect, crackle } = STYLES[shape];
  const sparks: Spark[] = [];
  const speed = size * S * drag;
  const add = (dx: number, dy: number, color: number) =>
    sparks.push(makeSpark(dx * speed, dy * speed, color));
  const addAt = (angle: number, v: number, color: number) =>
    sparks.push(sparkAt(angle, v * speed, color));
  /** Seen from the side, a ball has more sparks close to its edge. */
  const addBall = (count: number, radius: number, colorOf: (i: number) => number) => {
    for (let i = 0; i < count; i++) {
      const z = rand(-1, 1);
      addAt(rand(0, TAU), Math.sqrt(1 - z * z) * rand(0.92, 1.05) * radius, colorOf(i));
    }
  };

  if (isPrize(shape)) {
    for (const dot of prizeDots[shape]()) add(...dot);
  } else if (shape === "palm") {
    for (let i = 0; i < 22; i++) {
      for (let z = 0; z < 3; z++)
        addAt((i / 22) * TAU + z * 0.035, rand(0.9, 1.05) - z * 0.09, z === 0 ? 0 : 1);
    }
  } else if (shape === "cluster") {
    const turn = rand(0, TAU);
    for (let i = 0; i < 8; i++) addAt(turn + (i / 8) * TAU, rand(0.9, 1.15), i % 2);
  } else if (shape === "double") {
    for (let i = 0; i < 54; i++) addAt((i / 54) * TAU, rand(0.97, 1.03), 0);
    for (let i = 0; i < 34; i++) addAt((i / 34) * TAU + 0.05, rand(0.48, 0.54), 1);
  } else if (shape === "saturn") {
    addBall(46, 0.55, () => 0);
    const tilt = rand(-0.5, 0.5);
    for (let i = 0; i < 44; i++) {
      const [u, v] = [Math.cos((i / 44) * TAU) * 1.1, Math.sin((i / 44) * TAU) * 0.32];
      add(u * Math.cos(tilt) - v * Math.sin(tilt), u * Math.sin(tilt) + v * Math.cos(tilt), 1);
    }
  } else {
    const hasTwoColors = shape !== "chameleon";
    addBall(shape === "willow" ? 74 : 104, 1, (i) => (hasTwoColors && i % 3 === 0 ? 1 : 0));
  }
  sfx.firework(size, crackle);
  const firework: Firework = {
    isBold,
    effect,
    isBehindSun: false,
    flash: 1,
    x: endX,
    y: endY,
    time: 0,
    duration: rand(...life),
    colors: colors.map((color) => mixColors(color, fireworkColors.light, light)),
    sparks,
    drag,
    gravity: gravity * S,
    trail,
  };
  game.fireworks.push(firework);
  if (shape === "cluster") addBursts(firework);
}

/** Sparks all around the sun or the moon, like a small firework. They come from behind it. */
export function throwSparks(x: number, y: number, radius: number, isDay: boolean): void {
  const drag = 2.2;
  const halo = (count: number, size: number, color: number) =>
    Array.from({ length: count }, (_, i) =>
      sparkAt(
        ((i + rand(-0.2, 0.2)) / count) * TAU,
        radius * size * drag * rand(0.94, 1.06),
        color,
      ),
    );
  game.fireworks.push({
    // White sparks would not show in the light of the day.
    isBold: isDay,
    isBehindSun: true,
    flash: 0,
    x,
    y,
    time: 0,
    duration: 1.8,
    colors: isDay ? fireworkColors.day : fireworkColors.gold,
    sparks: [...halo(32, 1, 0), ...halo(22, 0.76, 1)],
    drag,
    gravity: 0.03 * view.S,
    trail: 0.3,
  });
}

function rocketPosition(rocket: Rocket, progress: number): [number, number] {
  const e = easeOut(progress);
  return [rocket.startX + (rocket.endX - rocket.startX) * e, view.H + (rocket.endY - view.H) * e];
}

export function updateFireworks(dt: number): void {
  for (const rocket of game.rockets) {
    rocket.time += dt;
    if (rocket.time > 0 && rocket.time <= dt) sfx.rocket();
    if (rocket.time >= FLIGHT_TIME) openFirework(rocket);
  }
  for (const firework of game.fireworks) firework.time += dt;
  game.fireworks = game.fireworks.filter((f) => f.time < f.duration);
  game.rockets = game.rockets.filter((r) => r.time < FLIGHT_TIME);
}

function drawRocket(rocket: Rocket, line: number, base: DOMMatrix): void {
  const { S } = view;
  const progress = clamp(rocket.time / FLIGHT_TIME, 0, 1);
  const [x, y] = rocketPosition(rocket, progress);
  const [tailX, tailY] = rocketPosition(rocket, Math.max(0, progress - 0.27));
  g.globalAlpha = 0.85;
  const stroke = makeStroke(line * 1.4, 9, 0);
  drawStreak(x, y, x - tailX, y - tailY, stroke, fireworkColors.rocket, 0, "", base);
  g.setTransform(base);
  for (let k = 0; k < 14; k++) {
    const p = progress - 0.02 - k * 0.028;
    if (p < 0) break;
    const [emberX, emberY] = rocketPosition(rocket, p);
    const drift = Math.sin(k * 12.9 + rocket.endY) * 0.5;
    g.globalAlpha = 0.55 * (1 - k / 14);
    drawDisc(
      fireworkColors.ember,
      emberX + drift * k * S * 0.0028,
      emberY + k * S * 0.0016,
      line * 0.6,
    );
  }
}

/*
 * Fireworks have hundreds of sparks. Stroking their lines on every frame is slow, in Firefox above all, so each
 * spark is a small image, painted once per color and length. Lengths double from one image to the next, so that
 * none is stretched much: the glow has to stay round.
 */
const SHORTEST_STREAK = 6;
/** Opacity of the light around the heads. */
const GLOW = 0.24;

/** What the streaks of one firework share. */
interface Stroke {
  /** In canvas pixels. */
  width: number;
  /** The more steps, the softer the tail. */
  steps: number;
  glow: number;
  /** Made once, as there are hundreds of streaks on each frame. */
  key: string;
}

function makeStroke(line: number, steps: number, glow: number): Stroke {
  const width = line * view.D;
  return { width, steps, glow, key: `${steps} ${glow} ${width.toFixed(1)}` };
}

/**
 * The trail of a spark, from its fading tail on the left to its bright head on the right. In canvas pixels.
 * `head` is the size of the head, for the width of the line.
 */
function streakSprite(
  length: number,
  { width: w, steps, glow, key: strokeKey }: Stroke,
  color: string,
  head: number,
  headColor: string,
): HTMLCanvasElement {
  const pad = Math.ceil(w * 2.5) + 1;
  const key = `${length} ${color} ${strokeKey} ${head} ${headColor}`;
  return sizedSprite(key, length + pad * 2, pad * 2, (c) => {
    c.strokeStyle = color;
    c.lineCap = "round";
    // Step -1 is a wide, faint glow around the head.
    for (let k = glow ? -1 : 0; k < steps; k++) {
      const from = pad + length * (1 - Math.max(0, k) / steps);
      c.lineWidth = k < 0 ? w * 5 : w * (1.3 - (0.9 * k) / steps);
      c.globalAlpha = k < 0 ? glow : 1 - k / steps;
      c.beginPath();
      c.moveTo(from, pad);
      c.lineTo(from - length / steps, pad);
      c.stroke();
    }
    c.globalAlpha = 1;
    if (head) fillEllipse(c, headColor, pad + length, pad, w * head, w * head);
  });
}

/** Draws a streak that ends at (x, y), and leaves the transform changed. */
function drawStreak(
  x: number,
  y: number,
  dx: number,
  dy: number,
  stroke: Stroke,
  color: string,
  head: number,
  headColor: string,
  base: DOMMatrix,
): void {
  const { D } = view;
  const distance = Math.hypot(dx, dy) || 1;
  const size = Math.max(0, Math.round(Math.log2((distance * D) / SHORTEST_STREAK)));
  const length = SHORTEST_STREAK * 2 ** size;
  const streak = streakSprite(length, stroke, color, head, headColor);
  const stretch = Math.max(0.7, (distance * D) / length);
  const cos = dx / distance;
  const sin = dy / distance;
  g.setTransform(cos * stretch, sin * stretch, -sin, cos, x * D + base.e, y * D + base.f);
  g.drawImage(streak, streak.height / 2 - streak.width, -streak.height / 2);
}

/** Bright heads, with a gentle final twinkle. */
function headSize({ isBold, effect, time, duration }: Firework, phase: number): number {
  if (isBold) return 2;
  if (effect === "glitter") return 1.5;
  if (time / duration < 0.4) return 1.1;
  const twinkle = 0.5 + 0.5 * Math.sin(time * 13 + phase * 3);
  if (twinkle < 0.35) return 0;
  return twinkle < 0.75 ? 0.85 : 1.1;
}

/** The sparks that come from behind the sun or the moon are drawn before it, and all the others after. */
export function drawFireworks(isBehindSun: boolean): void {
  if (!game.rockets.length && !game.fireworks.length) return;
  const { S } = view;
  // Keeps the shaking of the screen, if any.
  const base = g.getTransform();
  const line = Math.max(1.2, S * 0.0046);
  if (!isBehindSun)
    for (const rocket of game.rockets) if (rocket.time >= 0) drawRocket(rocket, line, base);

  for (const f of game.fireworks) {
    if (f.time < 0 || f.isBehindSun !== isBehindSun) continue;
    const age = f.time / f.duration;
    const hold = f.isBold ? 0.75 : 0.45;
    const alpha = age < hold ? 1 : Math.pow(1 - (age - hold) / (1 - hold), 1.2);
    const stroke = makeStroke(line, f.trail > 0.4 ? 6 : 4, GLOW);

    if (f.flash && f.time < 0.3) {
      const flash = 1 - f.time / 0.3;
      const size = S * 0.117;
      const k = ((1.3 - flash * 0.5) / 1.3) * f.flash;
      g.save();
      g.globalAlpha = flash;
      g.translate(f.x, f.y);
      g.scale(k, k);
      drawStill("flash", 0, 0, size, 1, (c) => {
        const gradient = c.createRadialGradient(0, 0, 0, 0, 0, size);
        gradient.addColorStop(0, fireworkColors.flash);
        gradient.addColorStop(1, fireworkColors.flashEnd);
        c.fillStyle = gradient;
        c.fillRect(-size, -size, size * 2, size * 2);
      });
      g.restore();
    }

    const tailTime = Math.max(0, f.time - f.trail);
    const spread = reach(f.drag, f.time);
    const tailSpread = reach(f.drag, tailTime);
    const drop = fall(f, f.time);
    const tailDrop = fall(f, tailTime);
    g.globalAlpha = alpha;
    for (const { vx, vy, color: first, phase } of f.sparks) {
      const hasChanged = f.time > CHANGE_TIME + phase * 0.12;
      if (f.effect === "glitter" && hasChanged && Math.sin(f.time * 7 + phase * 5) < 0) continue;
      const color = f.effect === "chameleon" && hasChanged ? 1 : first;
      const head = headSize(f, phase);
      const headColor = f.isBold ? f.colors[color] : fireworkColors.head;
      const dx = vx * (spread - tailSpread);
      const dy = vy * (spread - tailSpread) + drop - tailDrop;
      const x = f.x + vx * spread;
      const y = f.y + vy * spread + drop;
      drawStreak(x, y, dx, dy, stroke, f.colors[color], head, headColor, base);
    }
    g.setTransform(base);
  }
  g.globalAlpha = 1;
}
