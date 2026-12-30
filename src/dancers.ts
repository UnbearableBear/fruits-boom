import { sfx } from "./audio.ts";
import { type Expression, drawFace } from "./faces.ts";
import { FRUITS, type Fruit } from "./fruits.ts";
import { game } from "./state.ts";
import { TAU, clamp, rand, shuffled } from "./util.ts";
import { g, isPortrait, view } from "./view.ts";

/* Four fruits come and dance on the results screen, and react to taps. */

type Trick = "jump" | "squash" | "hops" | "burp" | "tickle";

const TRICKS: { name: Trick; duration: number; sound: () => void }[] = [
  { name: "jump", duration: 0.9, sound: sfx.bigJump },
  { name: "squash", duration: 1.1, sound: sfx.spring },
  { name: "hops", duration: 1, sound: sfx.hops },
  { name: "burp", duration: 1.5, sound: sfx.burp },
  { name: "tickle", duration: 0.9, sound: sfx.giggle },
];
const BEAT = 60 / 130;

interface Dancer {
  fruit: Fruit;
  trick: { name: Trick; duration: number; time: number; puffed: boolean } | null;
}

let dancers: Dancer[] = [];
let nextTrick = 0;

export function chooseDancers(): void {
  dancers = shuffled(FRUITS)
    .slice(0, 4)
    .map((fruit) => ({ fruit, trick: null }));
}

export function dancerPosition(i: number): { x: number; y: number; r: number } {
  const { W, H, R } = view;
  if (isPortrait()) return { x: W * [0.135, 0.38, 0.62, 0.865][i], y: H * 0.79, r: W * 0.1 };
  return { x: W * [0.09, 0.24, 0.675, 0.82][i], y: H * 0.752, r: Math.min(R * 0.98, W * 0.074) };
}

/** Returns true if a dancer was under the finger. */
export function tapDancer(x: number, y: number): boolean {
  if (game.phase !== "results") return false;
  const i = dancers.findIndex((_, index) => {
    const p = dancerPosition(index);
    return Math.abs(x - p.x) < p.r * 1.2 && y > p.y - p.r * 1.25 && y < p.y + p.r * 1.5;
  });
  if (i < 0) return false;
  const dancer = dancers[i];
  if (dancer.trick && dancer.trick.time < dancer.trick.duration * 0.6) return true;
  const { name, duration, sound } = TRICKS[nextTrick++ % TRICKS.length];
  dancer.trick = { name, duration, time: 0, puffed: false };
  sound();
  return true;
}

function puff(i: number): void {
  const { S, R } = view;
  const p = dancerPosition(i);
  for (let k = 0; k < 6; k++) {
    game.particles.push({
      color: "#d4ecf5",
      x: p.x,
      y: p.y + p.r * 0.2,
      vx: rand(-0.15, 0.15) * S,
      vy: -rand(0.1, 0.3) * S,
      life: rand(0.8, 1.3),
      maxLife: 1.3,
      size: rand(0.05, 0.12) * R,
      gravity: -0.05 * S,
      drag: 1,
      angle: 0,
      spin: 0,
      behind: false,
    });
  }
}

export function updateDancers(dt: number): void {
  dancers.forEach((dancer, i) => {
    const { trick } = dancer;
    if (!trick) return;
    trick.time += dt;
    if (trick.name === "burp" && !trick.puffed && trick.time > 0.5) {
      trick.puffed = true;
      puff(i);
    }
    if (trick.time >= trick.duration) dancer.trick = null;
  });
}

type Curve = [x0: number, y0: number, cx: number, cy: number, x1: number, y1: number];

function drawLimb(fruit: Fruit, [x0, y0, cx, cy, x1, y1]: Curve, width: number): void {
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [color, w] of [
    [fruit.outline, width + 9],
    [fruit.shade, width],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(cx, cy, x1, y1);
    g.stroke();
  }
}

function drawPaw(fruit: Fruit, x: number, y: number, angle: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.beginPath();
  g.ellipse(0, 0, 24, 21, 0, 0, TAU);
  g.fillStyle = fruit.light;
  g.fill();
  g.strokeStyle = fruit.outline;
  g.lineWidth = 4.5;
  g.stroke();
  g.lineWidth = 3.5;
  for (const finger of [-7, 7]) {
    g.beginPath();
    g.moveTo(finger, -19);
    g.lineTo(finger, -9);
    g.stroke();
  }
  g.restore();
}

function drawFoot(fruit: Fruit, x: number, y: number, side: number): void {
  g.beginPath();
  g.moveTo(x - side * 20, y + 14);
  g.lineTo(x - side * 20, y - 6);
  g.quadraticCurveTo(x - side * 16, y - 17, x, y - 17);
  g.quadraticCurveTo(x + side * 36, y - 16, x + side * 36, y + 5);
  g.quadraticCurveTo(x + side * 36, y + 14, x + side * 26, y + 14);
  g.closePath();
  g.fillStyle = fruit.light;
  g.fill();
  g.strokeStyle = fruit.outline;
  g.lineWidth = 4.5;
  g.lineJoin = "round";
  g.stroke();
}

interface Pose {
  /** Phase of the dance, in radians. */
  swing: number;
  jump: number;
  tilt: number;
  sx: number;
  sy: number;
  /** From 0 (down) to 1 (up). */
  arms: number;
  tremble: number;
  expression: Expression;
}

function dancerPose(dancer: Dancer, i: number, beat: number): Pose {
  const T = game.time;
  const swing = (beat * Math.PI) / 2 + ((i % 2) * Math.PI) / 2;
  const sway = Math.sin(swing);
  const bigBeat = ((beat % 8) + 8) % 8 >= 6;
  const idle: Expression = Math.floor(T * 1.2 + i) % 2 ? "laugh" : "smile";
  const pose: Pose = {
    swing,
    jump: Math.abs(Math.sin(beat * Math.PI)) * (bigBeat ? 46 : 20),
    tilt: sway * 0.13,
    sx: 1,
    sy: 1 - 0.06 * Math.pow(1 - Math.abs(sway), 3),
    arms: 1,
    tremble: 0,
    expression: idle,
  };
  if (!dancer.trick) return pose;
  const u = dancer.trick.time / dancer.trick.duration;
  switch (dancer.trick.name) {
    case "jump":
      pose.jump = Math.sin(u * Math.PI) * 95;
      pose.expression = "laugh";
      break;
    case "squash": {
      const wobble = Math.exp(-u * 3.5) * Math.cos(u * 22);
      pose.sy = 1 - 0.38 * wobble;
      pose.sx = 1 + 0.3 * wobble;
      pose.expression = "laugh";
      break;
    }
    case "hops":
      pose.jump = Math.abs(Math.sin(u * Math.PI * 3)) * 42 * (1 - u * 0.4);
      pose.arms = 0.5 + 0.5 * Math.sin(u * 30);
      pose.expression = "laugh";
      break;
    case "burp": {
      const swell = u < 0.35 ? u / 0.35 : Math.max(0, 1 - (u - 0.35) * 3);
      pose.sx = pose.sy = 1 + 0.2 * swell;
      pose.expression = u < 0.3 ? idle : u < 0.85 ? "wow" : "laugh";
      pose.tremble = u > 0.3 && u < 0.85 ? Math.sin(T * 60) * 3 : 0;
      break;
    }
    case "tickle":
      pose.tilt = Math.sin(u * 34) * 0.17 * (1 - u);
      pose.arms = 0.5 + 0.5 * Math.sin(u * 40);
      pose.expression = "laugh";
      break;
  }
  return pose;
}

export function drawDancers(): void {
  if (game.phase !== "results") return;
  const beat = (game.time - game.partyTime - 1.03) / BEAT;
  dancers.forEach((dancer, i) => {
    const entrance = 1 - Math.pow(1 - clamp((game.phaseTime - i * 0.05) / 0.3, 0, 1), 3);
    if (entrance <= 0) return;
    const { fruit } = dancer;
    const p = dancerPosition(i);
    const k = p.r / 100;
    const pose = dancerPose(dancer, i, beat);
    g.save();
    g.translate(p.x + pose.tremble * k, p.y + view.H * 0.62 * (1 - entrance) - pose.jump * k);
    g.scale(k, k);
    g.translate(0, 128);
    g.scale(pose.sx, pose.sy);
    g.translate(0, -128);
    g.rotate(pose.tilt);
    for (const side of [-1, 1]) {
      const step = Math.sin(pose.swing * 2 + side) * 7;
      drawLimb(fruit, [side * 36, 66, side * 38, 92, side * (38 + step), 112], 35);
      drawFoot(fruit, side * (38 + step), 118, side);
    }
    for (const side of [-1, 1]) {
      const { arms } = pose;
      const x = side * 118;
      const y = -48 * arms + 30 * (1 - arms) + Math.sin(pose.swing * 2 + side) * 11;
      drawLimb(fruit, [side * 70, 14, side * 116, 22, x, y], 33);
      drawPaw(fruit, x, y, side * 0.25);
    }
    g.drawImage(fruit.whole, -150, -150, 300, 300);
    g.scale(100 / fruit.radius, 100 / fruit.radius);
    drawFace(
      { kind: fruit, x: p.x, y: p.y, angle: 0, blinkOffset: i * 0.8, blinkEvery: 3.4 },
      pose.expression,
    );
    g.restore();
  });
}
