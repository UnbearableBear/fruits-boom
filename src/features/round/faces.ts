import { rottenColors } from "../../design/fruits.ts";
import { faceColors } from "../../design/pictures.ts";
import { pen, stroke } from "../../design/sizes.ts";
import { color } from "../../design/tokens.ts";
import { drawDisc, drawStill } from "../../engine/sprites.ts";
import { g } from "../../engine/view.ts";
import { type Context, ellipse, fillEllipse } from "../../lib/canvas.ts";
import { TAU } from "../../lib/math.ts";
import { type AnyFruit, type Fruit, type RottenFruit } from "../../world/fruits/fruits.ts";
import { type FlyingFruit, game } from "../../world/state.ts";

export type Expression = "smile" | "wow" | "laugh";

interface FaceOwner {
  kind: AnyFruit;
  x: number;
  y: number;
  angle: number;
  blinkOffset: number;
  blinkEvery: number;
}

/** Draws a face whose eyes follow the closest finger. The context must be centered on the fruit. */
export function drawFace(owner: FaceOwner, expression: Expression): void {
  const { kind } = owner;
  if (kind.rotten) {
    drawSickFace(kind);
    return;
  }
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
  const closed = blinking || expression === "laugh";
  g.save();
  g.translate(0, (kind.faceY * kind.radius) / 100);
  g.scale(k, k);
  drawStill(`face ${kind.light} ${kind.outline} ${expression} ${closed}`, 0, 0, 56, k, (c) =>
    paintFace(c, kind, expression, closed),
  );
  if (!closed) {
    for (const side of [-1, 1]) {
      drawStill("pupil", side * 13 + lookX * 1.1, -12 + lookY * 1.2, 12, k, (c) => {
        fillEllipse(c, color.ink, 0, 0, 8.6, 10.4);
        fillEllipse(c, faceColors.eye, 3, -4, 2.8, 3.2);
      });
    }
  }
  g.restore();
}

/** All of a face but the pupils, which move. */
function paintFace(c: Context, kind: Fruit, expression: Expression, closed: boolean): void {
  const lift = expression === "smile" ? 0 : 1;
  fillEllipse(c, kind.light, 0, 21, 37, 22);
  c.lineCap = "round";
  for (const side of [-1, 1]) {
    if (closed) {
      c.strokeStyle = color.ink;
      c.lineWidth = pen.bold;
      c.beginPath();
      c.arc(side * 17 * 1.1, -8, 12, Math.PI * 1.08, Math.PI * 1.92);
      c.stroke();
    } else {
      fillEllipse(c, faceColors.eye, side * 17, -15, 16.5, 21);
      c.lineWidth = pen.fine;
      c.strokeStyle = kind.outline;
      c.stroke();
    }
    c.strokeStyle = color.ink;
    c.lineWidth = pen.bold;
    c.beginPath();
    c.moveTo(side * 15, -45 - lift * 5);
    c.quadraticCurveTo(side * 23, -50 - lift * 5, side * 31, -44 - lift * 3);
    c.stroke();
  }
  c.beginPath();
  if (expression === "wow") {
    c.ellipse(0, 24, 10, 12, 0, 0, TAU);
  } else {
    c.moveTo(-20, 14);
    c.quadraticCurveTo(0, 20, 20, 14);
    c.quadraticCurveTo(17, 38, 0, 38);
    c.quadraticCurveTo(-17, 38, -20, 14);
    c.closePath();
  }
  c.fillStyle = faceColors.mouth;
  c.fill();
  c.clip();
  fillEllipse(c, faceColors.tongue, 0, 39, 13, 9);
}

/* ---------- Rotten fruit ---------- */

export function drawStink({ kind, x, y }: FlyingFruit): void {
  const r = kind.radius;
  const T = game.time;
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6 + T * 0.5;
    const size = r * (0.62 + 0.06 * Math.sin(T * 4 + i));
    drawDisc(
      rottenColors.stink,
      x + Math.cos(a) * r * 0.8,
      y + Math.sin(a) * r * 0.75,
      size,
      r * 0.58,
    );
  }
  g.lineCap = "round";
  g.lineWidth = r * stroke.thin;
  g.strokeStyle = rottenColors.fumes;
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
    // Three positions of the wings are enough.
    const flap = Math.round(Math.abs(Math.sin(T * 40 + i)) * 2) / 2;
    drawStill(`fly ${flap}`, x, y, z * 2.4, 1, (c) => {
      for (const side of [-1, 1]) {
        const wing = z * (0.4 + flap * 0.7);
        fillEllipse(c, faceColors.wing, side * z * 0.7, -z, z * 0.9, wing, side * -0.6);
      }
      fillEllipse(c, faceColors.fly, 0, 0, z * 1.15, z * 0.9);
    });
  }
}

function drawSickFace(kind: RottenFruit): void {
  const k = (kind.radius / 100) * kind.faceScale;
  g.save();
  g.translate(0, (kind.faceY * kind.radius) / 100);
  g.scale(k, k);
  drawStill("sick face", 0, 0, 56, k, paintSickFace);
  g.restore();
}

function paintSickFace(c: Context): void {
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const x of [-27, 27]) {
    fillEllipse(c, faceColors.sickEye, x, -10, 16, 18);
    c.lineWidth = pen.medium;
    c.strokeStyle = color.ink;
    c.stroke();
    fillEllipse(c, color.ink, x, -3, 6, 7);
    c.save();
    ellipse(c, x, -10, 16, 18);
    c.clip();
    c.fillStyle = faceColors.eyelid;
    c.fillRect(x - 18, -30, 36, 18);
    c.restore();
    c.beginPath();
    c.moveTo(x - 16, -12);
    c.lineTo(x + 16, -12);
    c.stroke();
  }
  c.lineWidth = pen.bold;
  c.beginPath();
  c.moveTo(-24, 32);
  c.quadraticCurveTo(-14, 18, -5, 28);
  c.quadraticCurveTo(5, 38, 12, 27);
  c.quadraticCurveTo(18, 19, 25, 31);
  c.stroke();
  fillEllipse(c, faceColors.drool, 12, 39, 8, 12);
  c.lineWidth = pen.medium;
  c.stroke();
}
