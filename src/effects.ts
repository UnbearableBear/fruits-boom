import { sizedSprite } from "./sprites.ts";
import { type Rocket, game } from "./state.ts";
import {
  type Context,
  TAU,
  clamp,
  context2d,
  fillEllipse,
  makeCanvas,
  mixColors,
  pick,
  rand,
} from "./util.ts";
import { g, view } from "./view.ts";

const MAX_PARTICLES = 900;

export interface SpriteParticle {
  vx: number;
  vy: number;
  life: number;
  size: number;
  gravity: number;
  drag?: number;
  spin?: number;
}

export function addSprite(
  image: HTMLCanvasElement,
  x: number,
  y: number,
  options: SpriteParticle,
): void {
  if (game.particles.length > MAX_PARTICLES) return;
  const { life, drag = 0, spin = 0 } = options;
  game.particles.push({
    ...options,
    image,
    x,
    y,
    maxLife: life,
    drag,
    angle: rand(0, 6),
    spin,
  });
}

export function addDrops(x: number, y: number, color: string, count: number, speed: number): void {
  for (let i = 0; i < count; i++) {
    const angle = rand(0, TAU);
    const v = rand(0.15, 1) * speed;
    if (game.particles.length >= MAX_PARTICLES) continue;
    game.particles.push({
      color,
      x,
      y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - speed * 0.35,
      life: rand(0.5, 1),
      maxLife: 1,
      size: rand(0.05, 0.17) * view.R,
      gravity: 1.5 * view.S,
      drag: 0,
      angle: 0,
      spin: 0,
    });
  }
}

export function updateParticles(dt: number): void {
  for (const p of game.particles) {
    p.life -= dt;
    p.vy += p.gravity * dt;
    if (p.drag) {
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow;
      p.vy *= slow;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.spin * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0 && p.y < view.H * 1.1);
}

export function drawParticles(): void {
  const { D } = view;
  for (const p of game.particles) {
    g.globalAlpha = clamp((p.life / p.maxLife) * 2.2, 0, 1);
    const cos = p.spin ? Math.cos(p.angle) * D : D;
    const sin = p.spin ? Math.sin(p.angle) * D : 0;
    g.setTransform(cos, sin, -sin, cos, p.x * D, p.y * D);
    if (p.image) {
      g.drawImage(p.image, -p.size / 2, -p.size / 2, p.size, p.size);
    } else {
      g.fillStyle = p.color ?? "#fff";
      g.beginPath();
      g.ellipse(0, 0, p.size, p.size, 0, 0, TAU);
      g.fill();
    }
  }
  g.setTransform(D, 0, 0, D, 0, 0);
  g.globalAlpha = 1;
}

/* ---------- Fireworks: thin, silent, and always behind the scenery ---------- */

const COLOR_PAIRS = [
  ["#ef5777", "#ffc857"],
  ["#ff8c42", "#ffe08a"],
  ["#e0a100", "#ff7aa2"],
  ["#2fae6d", "#c6e86b"],
  ["#2f9be0", "#9be7ff"],
  ["#6a6fe8", "#f78fd0"],
  ["#b257d6", "#ffd166"],
];
const FLIGHT_TIME = 0.85;

export function addRocket(
  delay: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): void {
  const startX = rand(minX, maxX) * view.W;
  const endY = rand(minY, maxY) * view.H;
  game.rockets.push({ time: -delay, startX, endX: 0, endY, started: false, dead: false });
}

const skipNext = { streak: false, giant: false };

/** Fires a few rockets, only every other time so that they stay special. */
export function celebrate(count: number, gap: number, reason: keyof typeof skipNext): void {
  skipNext[reason] = !skipNext[reason];
  if (!skipNext[reason]) return;
  for (let i = 0; i < Math.ceil(count * 0.4); i++) addRocket(i * gap, 0.1, 0.9, 0.14, 0.42);
}

/** Opens a firework: dozens of fine lines that spread, fall and twinkle. */
function openFirework(x: number, y: number): void {
  const { S } = view;
  const shape = pick(["peony", "peony", "double", "willow", "heart", "palm"]);
  let colors = pick(COLOR_PAIRS);
  const size = S * rand(0.25, 0.34);
  const drag = shape === "willow" ? 1.5 : 2.3;
  const sparks: { vx: number; vy: number; color: number; phase: number }[] = [];
  const add = (dx: number, dy: number, color: number) =>
    sparks.push({ vx: dx * size * drag, vy: dy * size * drag, color, phase: rand(0, TAU) });
  const addAt = (angle: number, v: number, color: number) =>
    add(Math.cos(angle) * v, Math.sin(angle) * v, color);

  if (shape === "heart") {
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * TAU;
      const dx = Math.pow(Math.sin(a), 3);
      const dy =
        -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;
      const v = i % 2 ? 1 : 0.62;
      add(dx * v, dy * v, i % 2 ? 0 : 1);
    }
  } else if (shape === "palm") {
    for (let i = 0; i < 22; i++) {
      for (let z = 0; z < 3; z++)
        addAt((i / 22) * TAU + z * 0.035, rand(0.9, 1.05) - z * 0.09, z === 0 ? 0 : 1);
    }
  } else if (shape === "double") {
    for (let i = 0; i < 54; i++) addAt((i / 54) * TAU, rand(0.97, 1.03), 0);
    for (let i = 0; i < 34; i++) addAt((i / 34) * TAU + 0.05, rand(0.48, 0.54), 1);
  } else {
    for (let i = 0; i < (shape === "willow" ? 74 : 104); i++) {
      const z = rand(-1, 1);
      addAt(rand(0, TAU), Math.sqrt(1 - z * z) * rand(0.92, 1.05), i % 3 === 0 ? 1 : 0);
    }
  }
  if (shape === "willow") colors = ["#e9a820", "#ffe59a"];
  const trails: Record<string, number> = { willow: 0.6, palm: 0.42, peony: 0.34 };
  game.fireworks.push({
    x,
    y,
    time: 0,
    duration: shape === "willow" ? 2.9 : rand(1.9, 2.3),
    colors,
    nightColors: colors.map((color) => mixColors(color, "#ffffff", 0.38)),
    sparks,
    drag,
    gravity: (shape === "willow" ? 0.34 : 0.17) * S,
    trail: trails[shape] ?? 0.28,
  });
}

function rocketPosition(rocket: Rocket, progress: number): [number, number] {
  const e = 1 - (1 - progress) * (1 - progress);
  return [rocket.startX + (rocket.endX - rocket.startX) * e, view.H + (rocket.endY - view.H) * e];
}

export function updateFireworks(dt: number): void {
  for (const rocket of game.rockets) {
    rocket.time += dt;
    if (rocket.time < 0) continue;
    if (!rocket.started) {
      rocket.started = true;
      rocket.endX = rocket.startX + rand(-0.06, 0.06) * view.W;
    }
    if (rocket.time >= FLIGHT_TIME) {
      rocket.dead = true;
      openFirework(...rocketPosition(rocket, 1));
    }
  }
  for (const firework of game.fireworks) firework.time += dt;
  game.fireworks = game.fireworks.filter((f) => f.time < f.duration);
  game.rockets = game.rockets.filter((r) => !r.dead);
}

function drawRocket(rocket: Rocket, line: number, night: boolean): void {
  const { S } = view;
  const progress = clamp(rocket.time / FLIGHT_TIME, 0, 1);
  g.strokeStyle = night ? "#ffe9a8" : "#e9a23b";
  for (let k = 0; k < 9; k++) {
    g.globalAlpha = 0.85 * (1 - k / 9);
    g.lineWidth = line * 1.7 * (1 - k / 10);
    g.beginPath();
    g.moveTo(...rocketPosition(rocket, Math.max(0, progress - k * 0.03)));
    g.lineTo(...rocketPosition(rocket, Math.max(0, progress - (k + 1) * 0.03)));
    g.stroke();
  }
  g.fillStyle = night ? "#fff3c4" : "#efb04f";
  for (let k = 0; k < 14; k++) {
    const p = progress - 0.02 - k * 0.028;
    if (p < 0) break;
    const [x, y] = rocketPosition(rocket, p);
    const drift = Math.sin(k * 12.9 + rocket.endY) * 0.5;
    g.globalAlpha = 0.55 * (1 - k / 14);
    g.beginPath();
    g.arc(x + drift * k * S * 0.0028, y + k * S * 0.0016, line * 0.6, 0, TAU);
    g.fill();
  }
}

/*
 * Fireworks have hundreds of sparks. Stroking their lines on every frame is slow, in Firefox above all, so each
 * spark is a small image, painted once per color and length. Lengths double from one image to the next, so that
 * none is stretched much: the glow has to stay round.
 */
const SHORTEST_STREAK = 6;
const DOT_SCALE = 1.15;

function sparkSprite(
  key: string,
  width: number,
  height: number,
  paint: (c: Context) => void,
): HTMLCanvasElement {
  return sizedSprite(key, () => {
    const sprite = makeCanvas(width, height);
    paint(context2d(sprite));
    return sprite;
  });
}

/** The trail of a spark, from its fading tail on the left to its glowing head on the right. In canvas pixels. */
function streakSprite(
  length: number,
  color: string,
  steps: number,
  glow: number,
  line: number,
): HTMLCanvasElement {
  const w = line * view.D;
  const pad = Math.ceil(w * 2.5) + 1;
  const key = `${length} ${color} ${steps} ${glow} ${w.toFixed(1)}`;
  return sparkSprite(key, length + pad * 2, pad * 2, (c) => {
    c.strokeStyle = color;
    c.lineCap = "round";
    // Step -1 is a wide, faint glow around the head.
    for (let k = -1; k < steps; k++) {
      const from = pad + length * (1 - Math.max(0, k) / steps);
      c.lineWidth = k < 0 ? w * 5 : w * (1.3 - (0.9 * k) / steps);
      c.globalAlpha = k < 0 ? glow : 1 - k / steps;
      c.beginPath();
      c.moveTo(from, pad);
      c.lineTo(from - length / steps, pad);
      c.stroke();
    }
  });
}

function dotSprite(color: string, line: number): HTMLCanvasElement {
  const r = line * view.D * DOT_SCALE;
  const size = Math.ceil(r) * 2 + 2;
  return sparkSprite(`dot ${color} ${r.toFixed(1)}`, size, size, (c) =>
    fillEllipse(c, color, size / 2, size / 2, r, r),
  );
}

export function drawFireworks(): void {
  if (!game.rockets.length && !game.fireworks.length) return;
  const { S, D } = view;
  // Keeps the shaking of the screen, if any.
  const base = g.getTransform();
  const line = Math.max(1.2, S * 0.0046);
  const night = game.night > 0.45;
  g.lineCap = "round";
  for (const rocket of game.rockets) if (rocket.started) drawRocket(rocket, line, night);

  for (const f of game.fireworks) {
    const age = f.time / f.duration;
    const alpha = age < 0.45 ? 1 : Math.pow(1 - (age - 0.45) / 0.55, 1.2);
    const steps = f.trail > 0.4 ? 6 : 4;
    const reach = (t: number) => (1 - Math.exp(-f.drag * t)) / f.drag;
    const xAt = (vx: number, t: number) => f.x + vx * reach(t);
    const yAt = (vy: number, t: number) =>
      f.y + vy * reach(t) + ((f.gravity * (t - reach(t))) / f.drag) * 1.6;

    if (f.time < 0.3) {
      const flash = 1 - f.time / 0.3;
      const size = S * 0.09 * (1.3 - flash * 0.5);
      const gradient = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, size);
      gradient.addColorStop(0, `rgba(255,248,215,${0.7 * flash})`);
      gradient.addColorStop(1, "rgba(255,240,190,0)");
      g.globalAlpha = 1;
      g.fillStyle = gradient;
      g.fillRect(f.x - size, f.y - size, size * 2, size * 2);
    }

    const colors = night ? f.nightColors : f.colors;
    const streaks: HTMLCanvasElement[][] = [[], []];
    const dot = dotSprite(night ? "#fffdf0" : f.colors[1], line);
    const tailTime = Math.max(0, f.time - f.trail);
    g.globalAlpha = alpha;
    for (const spark of f.sparks) {
      const x = xAt(spark.vx, f.time);
      const y = yAt(spark.vy, f.time);
      const dx = x - xAt(spark.vx, tailTime);
      const dy = y - yAt(spark.vy, tailTime);
      const distance = Math.hypot(dx, dy) || 1;
      const size = Math.max(0, Math.round(Math.log2((distance * D) / SHORTEST_STREAK)));
      const length = SHORTEST_STREAK * 2 ** size;
      const streak = (streaks[spark.color][size] ??= streakSprite(
        length,
        colors[spark.color],
        steps,
        night ? 0.24 : 0.15,
        line,
      ));
      const stretch = Math.max(0.7, (distance * D) / length);
      const cos = dx / distance;
      const sin = dy / distance;
      g.setTransform(cos * stretch, sin * stretch, -sin, cos, x * D + base.e, y * D + base.f);
      g.drawImage(streak, streak.height / 2 - streak.width, -streak.height / 2);
    }

    // Bright heads, with a gentle final twinkle
    g.globalAlpha = Math.min(1, alpha * 1.25);
    for (const spark of f.sparks) {
      const twinkle = age < 0.4 ? 1 : 0.5 + 0.5 * Math.sin(f.time * 13 + spark.phase * 3);
      if (twinkle < 0.35) continue;
      const x = xAt(spark.vx, f.time) * D + base.e;
      const y = yAt(spark.vy, f.time) * D + base.f;
      const k = (0.55 + 0.6 * twinkle) / DOT_SCALE;
      g.setTransform(k, 0, 0, k, x, y);
      g.drawImage(dot, -dot.width / 2, -dot.height / 2);
    }
    g.setTransform(base);
  }
  g.globalAlpha = 1;
}
