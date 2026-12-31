import { skyColors } from "../../design/scenery.ts";
import { drawStill } from "../../engine/sprites.ts";
import { g, view } from "../../engine/view.ts";
import { TAU, rand } from "../../lib/math.ts";

let clouds: { x: number; y: number; scale: number; speed: number }[] = [];

export function initClouds(): void {
  clouds = Array.from({ length: 4 }, () => ({
    x: rand(0, 1),
    y: rand(0.07, 0.38),
    scale: rand(0.7, 1.25),
    speed: rand(0.004, 0.01),
  }));
}

export function drawClouds(): void {
  for (const cloud of clouds) {
    const s = 1.25 * view.S * 0.085;
    g.save();
    g.translate(cloud.x * view.W, cloud.y * view.H);
    g.scale(cloud.scale / 1.25, cloud.scale / 1.25);
    drawStill("cloud", 0, 0, s * 1.5, 1, (c) => {
      c.fillStyle = skyColors.cloud;
      c.beginPath();
      c.arc(-s * 0.9, 0, s * 0.55, 0, TAU);
      c.arc(-s * 0.2, -s * 0.35, s * 0.75, 0, TAU);
      c.arc(s * 0.65, -s * 0.1, s * 0.62, 0, TAU);
      c.rect(-s * 0.9, 0, s * 1.6, s * 0.52);
      c.fill();
    });
    g.restore();
  }
}

export function updateClouds(dt: number): void {
  for (const cloud of clouds) {
    cloud.x += cloud.speed * dt;
    if (cloud.x > 1.2) cloud.x = -0.2;
  }
}
