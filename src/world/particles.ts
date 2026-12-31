import { color } from "../design/tokens.ts";
import { drawDisc } from "../engine/sprites.ts";
import { g, view } from "../engine/view.ts";
import { TAU, clamp, rand } from "../lib/math.ts";
import { game } from "./state.ts";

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
      drawDisc(p.color ?? color.onAccent, 0, 0, p.size);
    }
  }
  g.setTransform(D, 0, 0, D, 0, 0);
  g.globalAlpha = 1;
}
