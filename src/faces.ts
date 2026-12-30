import type { Fruit } from "./fruits.ts";
import { type FlyingFruit, game } from "./state.ts";
import { INK, TAU, ellipse, fillEllipse } from "./util.ts";
import { g } from "./view.ts";

export type Expression = "smile" | "wow" | "laugh";

interface FaceOwner {
  kind: Fruit;
  x: number;
  y: number;
  angle: number;
  blinkOffset: number;
  blinkEvery: number;
}

/** Draws a face whose eyes follow the closest finger. The context must be centered on the fruit. */
export function drawFace(owner: FaceOwner, expression: Expression): void {
  const { kind } = owner;
  const k = (kind.radius / 100) * kind.faceScale;
  let lookX = 0;
  let lookY = -2;
  let closest = 1e9;
  for (const pointer of game.pointers.values()) {
    const distance = Math.hypot(pointer.x - owner.x, pointer.y - owner.y);
    if (distance >= closest) continue;
    closest = distance;
    const a = Math.atan2(pointer.y - owner.y, pointer.x - owner.x) - owner.angle;
    lookX = Math.cos(a) * 4;
    lookY = Math.sin(a) * 4;
  }
  const blinking = (game.time + owner.blinkOffset) % owner.blinkEvery < 0.12;
  const lift = expression === "smile" ? 0 : 1;

  g.save();
  g.translate(0, (kind.faceY * kind.radius) / 100);
  g.scale(k, k);
  fillEllipse(g, kind.light, 0, 21, 37, 22);
  for (const side of [-1, 1]) {
    g.lineCap = "round";
    if (blinking || expression === "laugh") {
      g.strokeStyle = INK;
      g.lineWidth = 6.5;
      g.beginPath();
      g.arc(side * 17 * 1.1, -8, 12, Math.PI * 1.08, Math.PI * 1.92);
      g.stroke();
    } else {
      const x = side * 13 + lookX * 1.1;
      fillEllipse(g, "#fff", side * 17, -15, 16.5, 21);
      g.lineWidth = 3;
      g.strokeStyle = kind.outline;
      g.stroke();
      fillEllipse(g, INK, x, -12 + lookY * 1.2, 8.6, 10.4);
      fillEllipse(g, "#fff", x + 3, -16 + lookY * 1.2, 2.8, 3.2);
    }
    g.strokeStyle = INK;
    g.lineWidth = 7.5;
    g.beginPath();
    g.moveTo(side * 15, -45 - lift * 5);
    g.quadraticCurveTo(side * 23, -50 - lift * 5, side * 31, -44 - lift * 3);
    g.stroke();
  }
  g.beginPath();
  if (expression === "wow") {
    g.ellipse(0, 24, 10, 12, 0, 0, TAU);
  } else {
    g.moveTo(-20, 14);
    g.quadraticCurveTo(0, 20, 20, 14);
    g.quadraticCurveTo(17, 38, 0, 38);
    g.quadraticCurveTo(-17, 38, -20, 14);
    g.closePath();
  }
  g.fillStyle = "#6d3f58";
  g.fill();
  g.save();
  g.clip();
  fillEllipse(g, "#f08f9c", 0, 39, 13, 9);
  g.restore();
  g.restore();
}

/* ---------- Rotten fruit ---------- */

export function drawStink({ kind, x, y }: FlyingFruit): void {
  const r = kind.radius;
  const T = game.time;
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6 + T * 0.5;
    const size = r * (0.62 + 0.06 * Math.sin(T * 4 + i));
    fillEllipse(
      g,
      "rgba(168,190,104,.36)",
      x + Math.cos(a) * r * 0.8,
      y + Math.sin(a) * r * 0.75,
      size,
      r * 0.58,
    );
  }
  g.lineCap = "round";
  g.lineWidth = r * 0.09;
  g.strokeStyle = "#9db663";
  [-0.55, 0, 0.55].forEach((offset, i) => {
    g.beginPath();
    for (let k = 0; k <= 8; k++) {
      g.lineTo(
        x + offset * r + Math.sin(k * 0.9 + T * 5 + i) * r * 0.09,
        y - r * (1.02 + k * 0.075),
      );
    }
    g.stroke();
  });
}

export function drawFlies(fruit: FlyingFruit): void {
  const r = fruit.kind.radius;
  const T = game.time;
  const z = r * 0.085;
  for (let i = 0; i < 4; i++) {
    const a = T * (2.6 + i * 0.5) + i * 1.7;
    const x = fruit.x + Math.cos(a) * r * 1.25;
    const y = fruit.y + Math.sin(a * 1.3) * r * 0.95;
    const flap = Math.abs(Math.sin(T * 40 + i));
    for (const side of [-1, 1]) {
      fillEllipse(
        g,
        "rgba(255,255,255,.85)",
        x + side * z * 0.7,
        y - z,
        z * 0.9,
        z * (0.4 + flap * 0.7),
        side * -0.6,
      );
    }
    fillEllipse(g, "#241a26", x, y, z * 1.15, z * 0.9);
  }
}

export function drawSickFace({ kind }: FlyingFruit): void {
  const k = (kind.radius / 100) * kind.faceScale;
  g.save();
  g.translate(0, (kind.faceY * kind.radius) / 100);
  g.scale(k, k);
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const x of [-27, 27]) {
    fillEllipse(g, "#f3f2c4", x, -10, 16, 18);
    g.lineWidth = 4;
    g.strokeStyle = INK;
    g.stroke();
    fillEllipse(g, INK, x, -3, 6, 7);
    g.save();
    ellipse(g, x, -10, 16, 18);
    g.clip();
    g.fillStyle = "#56651f";
    g.fillRect(x - 18, -30, 36, 18);
    g.restore();
    g.beginPath();
    g.moveTo(x - 16, -12);
    g.lineTo(x + 16, -12);
    g.stroke();
  }
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(-24, 32);
  g.quadraticCurveTo(-14, 18, -5, 28);
  g.quadraticCurveTo(5, 38, 12, 27);
  g.quadraticCurveTo(18, 19, 25, 31);
  g.stroke();
  fillEllipse(g, "#9ccf3a", 12, 39, 8, 12);
  g.lineWidth = 4;
  g.stroke();
  g.restore();
}
