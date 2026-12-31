import { duration, easeOutBack, progress } from "../../design/motion.ts";
import { EXPLOSION_COLORS } from "../../design/pictures.ts";
import { confettiLife, confettiSize, controlSize, giantSize, stroke } from "../../design/sizes.ts";
import { color, explosionColors } from "../../design/tokens.ts";
import { fitScreen, g, isPortrait, view } from "../../engine/view.ts";
import { type Context } from "../../lib/canvas.ts";
import { type Circle, smoothLine, toLocal } from "../../lib/geometry.ts";
import { TAU, rand } from "../../lib/math.ts";
import { Button } from "../../ui/button.ts";
import { fallSpeed } from "../../world/difficulty.ts";
import { CRACK_STAGES, crackLines, drawOpenCuts } from "../../world/explosion/cuts.ts";
import {
  dropSwelling,
  dropSwellings,
  makeSwelling,
  prepareMore,
  startSwelling,
} from "../../world/explosion/swelling.ts";
import { celebrate } from "../../world/fireworks.ts";
import { type Fruit, fruitNamed, renderFruit } from "../../world/fruits/fruits.ts";
import { type FruitName } from "../../world/fruits/shapes.ts";
import { addDrops, addSprite } from "../../world/particles.ts";
import { sfx } from "../../world/sounds.ts";
import {
  type GiantFruit,
  type Pointer,
  type Stroke,
  type Swelling,
  game,
} from "../../world/state.ts";
import { heart, star } from "../../world/stickers.ts";
import { drawFace } from "./faces.ts";
import { lengthInside, outlinePath } from "./outline.ts";

/*
 * The giant fruit can be slashed freely, lifting the finger or not. Pressing the explosion button
 * makes the whole fruit swell while light shines out of the cuts, then the pieces drift apart, exactly along the
 * strokes. Without any cut, the fruit cracks by itself, from the inside.
 */

const ORDER: FruitName[] = [
  "watermelon",
  "orange",
  "strawberry",
  "kiwi",
  "pineapple",
  "apple",
  "lemon",
];
const ENTRANCE_TIME = duration.grand;
/** A stroke must run this far inside the fruit to count (its radius is 100). */
const MIN_STROKE = 25;
/** It leaves by itself if nobody touches it. */
const PATIENCE = 13;

let nextGiant = 0;

function giantRadius(name: FruitName): number {
  return fitScreen(giantSize) / (name === "pineapple" ? 1.15 : 1);
}

function giantCenterY(): number {
  return view.H * (isPortrait() ? 0.44 : 0.52);
}

function enlarge(source: Fruit): Fruit {
  const radius = giantRadius(source.name);
  return { ...source, ...renderFruit(source, radius), radius, faceScale: source.faceScale * 0.85 };
}

function clearStrokes(): void {
  for (const pointer of game.pointers.values()) pointer.stroke = null;
}

const nextSource = () => fruitNamed(ORDER[nextGiant % ORDER.length]);

/** Traces the giant fruit of this round before the countdown: it takes a moment on phones. */
export function prepareGiant(): void {
  outlinePath(nextSource());
}

export function launchGiant(): void {
  const source = nextSource();
  nextGiant++;
  const kind = enlarge(source);
  game.giant = {
    kind,
    source,
    x: view.W / 2,
    y: view.H + kind.radius * 1.6,
    angle: 0,
    blinkOffset: 0,
    blinkEvery: 3,
    time: 0,
    lastTouched: 0,
    lastSound: -1,
    strokes: [],
    buttonTime: 0,
    leaving: false,
    vy: 0,
  };
  clearStrokes();
  sfx.giantArrives();
}

/** Adapts the giant fruit to a new screen size. */
export function resizeGiant(): void {
  const { giant } = game;
  if (giant) {
    giant.kind = enlarge(giant.source);
    giant.x = view.W / 2;
    giant.y = giantCenterY();
  }
  // The others are a word of the title or flying fruits: their place and their shape change too much to go on.
  dropSwellings((swelling) => swelling.giant);
  for (const swelling of game.swellings) {
    swelling.x = view.W / 2;
    swelling.y = giantCenterY();
  }
}

function activeStrokes(): Stroke[] {
  return [...game.pointers.values()].flatMap((p) => p.stroke ?? []);
}

export function strokeGiant(
  pointer: Pointer,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): void {
  const { giant } = game;
  if (!giant || giant.time < ENTRANCE_TIME || giant.leaving) return;
  const { radius, juice } = giant.kind;
  const place = { x: giant.x, y: giant.y, angle: 0, radius };
  const from = toLocal(place, ax, ay);
  const to = toLocal(place, bx, by);
  pointer.stroke ??= { points: [from], inside: 0 };
  pointer.stroke.points.push(to);
  const inside = lengthInside(giant.kind, from, to);
  if (!inside) return;
  pointer.stroke.inside += inside;
  giant.lastTouched = giant.time;
  if (game.time - giant.lastSound > 0.13) {
    giant.lastSound = game.time;
    sfx.slit();
    addDrops(bx, by, juice, 5, 0.5 * view.S);
  }
}

export function endStroke(pointer: Pointer): void {
  const { giant } = game;
  if (!giant || !pointer.stroke) return;
  const { points, inside } = pointer.stroke;
  if (inside >= MIN_STROKE) giant.strokes.push({ points: smoothLine(points), inside });
  pointer.stroke = null;
}

export function explosionButtonPlace(giant: GiantFruit): Circle {
  const { W, H } = view;
  const size = fitScreen(controlSize.large);
  if (isPortrait()) return { x: W / 2, y: H * 0.77, r: size };
  const { radius } = giant.kind;
  const margin = W / 2 - radius;
  return { x: W / 2 + radius + margin * 0.46, y: H * 0.54, r: Math.min(size, margin * 0.33) };
}

/** The cracks of a giant fruit that explodes without any cut, prepared a little on each frame. */
let cracks: Swelling | null = null;

function dropCracks(): void {
  if (cracks) dropSwelling(cracks);
  cracks = null;
}

const explosionOf = (giant: GiantFruit) => ({
  kind: giant.kind,
  x: giant.x,
  y: giant.y,
  giant: true,
  drawFace: (swollen: number) => drawFace(giant, swollen > 0.55 ? "wow" : "laugh"),
  onBurst: burst,
});

function cracksOf(giant: GiantFruit): Swelling {
  // The fruit is painted again when the size of the screen changes.
  if (cracks?.kind !== giant.kind) dropCracks();
  cracks ??= makeSwelling({
    ...explosionOf(giant),
    cause: "cracks",
    lines: crackLines([-24, 24], 5, 165),
    stageCount: CRACK_STAGES,
  });
  return cracks;
}

function detonate(giant: GiantFruit): void {
  // The fingers that are still cutting.
  for (const pointer of game.pointers.values()) endStroke(pointer);
  const { strokes } = giant;
  game.giant = null;
  if (!strokes.length) {
    startSwelling(cracksOf(giant));
    cracks = null;
    return;
  }
  strokes.sort((a, b) => b.inside - a.inside);
  sfx.cut(giant.kind);
  const lines = strokes.map((s) => s.points);
  startSwelling(makeSwelling({ ...explosionOf(giant), cause: "cut", lines }));
}

/** Between the explosion and the results, in seconds. */
const PAUSE_AFTER_BURST = 2;

function burst({ x, y, kind, lines, pieces }: Swelling): void {
  const { S, R } = view;
  const count = pieces.length;
  // Time to watch the pieces drift apart before the results.
  game.waitTime = -PAUSE_AFTER_BURST;
  game.score++;
  game.streak++;
  game.sunJoy = 3;
  for (const line of lines.slice(0, 8)) {
    for (let i = 0; i < line.length; i += Math.max(1, Math.floor(line.length / 10))) {
      const [px, py] = line[i];
      if (Math.hypot(px, py) >= 100) continue;
      addDrops(x + (px * kind.radius) / 100, y + (py * kind.radius) / 100, kind.juice, 5, 0.6 * S);
    }
  }
  for (let i = 0; i < Math.min(30, 8 + count * 2); i++) {
    const angle = rand(0, TAU);
    const speed = rand(0.3, 1) * S;
    addSprite(i % 2 ? star() : heart(), x, y, {
      vx: Math.cos(angle) * speed * 0.7,
      vy: Math.sin(angle) * speed * 0.7 - 0.15 * S,
      life: rand(...confettiLife.long),
      size: rand(...confettiSize.large) * R,
      gravity: 0.35 * S,
      drag: 0.7,
      spin: rand(-6, 6),
    });
  }
  celebrate(Math.min(6, 2 + Math.floor(count / 4)), 0.4, "giant");
}

export function updateGiant(giant: GiantFruit, dt: number): void {
  const { H } = view;
  const { radius } = giant.kind;
  giant.time += dt;
  if (activeStrokes().length) giant.lastTouched = giant.time;
  if (giant.leaving) {
    giant.vy += fallSpeed() * dt;
    giant.y += giant.vy * dt;
    if (giant.y > H + radius * 2) {
      game.giant = null;
      game.streak = 0;
    }
    return;
  }
  const entrance = progress(giant.time, ENTRANCE_TIME);
  const start = H + radius * 1.6;
  giant.y = start + (giantCenterY() - start) * easeOutBack(entrance);
  if (entrance < 1) return;
  giant.buttonTime += dt;
  if (giant.strokes.length) {
    dropCracks();
    return;
  }
  prepareMore(cracksOf(giant));
  if (giant.time - giant.lastTouched > PATIENCE) {
    dropCracks();
    giant.leaving = true;
    giant.vy = -0.2 * H;
  }
}

/* ---------- Drawing ---------- */

export function drawGiant(): void {
  const { giant } = game;
  if (!giant) return;
  const size = giant.kind.radius * 3;
  const active = activeStrokes();
  const strokes = [
    ...giant.strokes.map((s) => s.points),
    ...active.map((s) => smoothLine(s.points)),
  ];
  const breath = strokes.length ? 0 : 0.018 * Math.sin(game.time * 4);
  g.save();
  g.translate(giant.x, giant.y);
  g.scale(1 + breath, 1 - breath);
  g.drawImage(giant.kind.whole, -size / 2, -size / 2, size, size);
  drawFace(giant, strokes.length ? "laugh" : "smile");
  drawOpenCuts(giant.kind, strokes);
  g.restore();
}

function starPath(
  c: Context,
  radius: number,
  points: number,
  inner: number,
  rotation: number,
): void {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = rotation + (i * Math.PI) / points;
    const r = i % 2 ? radius * inner : radius * (1 + 0.16 * Math.sin(i * 2.7));
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
}

const EXPLOSION: [color: string, size: number, points: number, inner: number, rotation: number][] =
  [
    [EXPLOSION_COLORS[0], 0.6, 11, 0.6, 0.2],
    [EXPLOSION_COLORS[1], 0.45, 11, 0.6, 0.42],
    [EXPLOSION_COLORS[2], 0.32, 9, 0.58, 0.1],
    [EXPLOSION_COLORS[3], 0.18, 8, 0.6, 0.3],
  ];

/** The explosion button fades in shortly after the giant fruit has arrived, in seconds. */
const BUTTON_DELAY = duration.instant;

export const explosionButton = new Button({
  place: () => {
    const { giant } = game;
    return giant && !giant.leaving && giant.buttonTime > BUTTON_DELAY
      ? explosionButtonPlace(giant)
      : null;
  },
  opacity: () => progress((game.giant?.buttonTime ?? 0) - BUTTON_DELAY, duration.slow),
  colors: explosionColors,
  symbol: (c, r, shadow) => {
    EXPLOSION.forEach(([shade, size, points, inner, rotation], i) => {
      starPath(c, r * size, points, inner, rotation);
      if (i === 0) {
        c.lineWidth = r * stroke.thin;
        c.strokeStyle = shadow ?? color.onAccent;
        c.stroke();
      }
      c.fillStyle = shadow ?? shade;
      c.fill();
    });
  },
  onPress: () => {
    if (game.giant) detonate(game.giant);
  },
});
