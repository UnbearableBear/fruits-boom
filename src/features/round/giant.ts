import { duration, easeOutBack, progress } from "../../design/motion.ts";
import { EXPLOSION_COLORS } from "../../design/pictures.ts";
import { controlSize, giantSize, stroke } from "../../design/sizes.ts";
import { color, explosionColors } from "../../design/tokens.ts";
import { drawCentered } from "../../engine/sprites.ts";
import { fitScreen, g, isPortrait, view } from "../../engine/view.ts";
import { type Context, freeCanvas } from "../../lib/canvas.ts";
import { type Circle, type Point, smoothLine, toLocal } from "../../lib/geometry.ts";
import { TAU, rand } from "../../lib/math.ts";
import { Button } from "../../ui/button.ts";
import { keepActive } from "../../world/cutting.ts";
import { fallSpeed } from "../../world/difficulty.ts";
import {
  CRACK_STAGES,
  crackLines,
  drawCutPictures,
  freeCuts,
  paintCuts,
} from "../../world/explosion/cuts.ts";
import { isOn, lengthOn, smallCopy } from "../../world/explosion/grid.ts";
import { cutThrough } from "../../world/explosion/pieces.ts";
import { dropSwellings, makeSwelling, startSwelling } from "../../world/explosion/swelling.ts";
import { celebrate } from "../../world/fireworks.ts";
import { type Fruit, fruitNamed, renderFruit } from "../../world/fruits/fruits.ts";
import { type FruitName } from "../../world/fruits/shapes.ts";
import { addDrops, addConfetti } from "../../world/particles.ts";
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

function enlarge(name: FruitName): Fruit {
  const source = fruitNamed(name);
  const radius = giantRadius(name);
  const whole = renderFruit(source, radius);
  return { ...source, whole, radius, faceScale: source.faceScale * 0.85 };
}

function clearStrokes(): void {
  for (const pointer of game.pointers.values()) pointer.stroke = null;
}

export function launchGiant(): void {
  const kind = enlarge(ORDER[nextGiant++ % ORDER.length]);
  game.giant = {
    kind,
    x: view.W / 2,
    y: view.H + kind.radius * 1.6,
    angle: 0,
    blinkOffset: 0,
    blinkEvery: 3,
    time: 0,
    lastTouched: 0,
    lastSound: -1,
    strokes: [],
    cuts: {},
    paintedCuts: "",
    leaving: false,
    vy: 0,
  };
  clearStrokes();
  sfx.giantArrives();
}

function freeGiant(giant: GiantFruit): void {
  freeCanvas(giant.kind.whole);
  freeCuts(giant.cuts);
  Object.assign(giant, { cuts: {}, paintedCuts: "" } satisfies Partial<GiantFruit>);
}

export function dropGiant(): void {
  if (game.giant) freeGiant(game.giant);
  game.giant = null;
}

/** Adapts the giant fruit to a new screen size. */
export function resizeGiant(): void {
  const { giant } = game;
  if (giant) {
    freeGiant(giant);
    giant.kind = enlarge(giant.kind.name);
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

const placeOf = ({ x, y, angle, kind }: GiantFruit) => ({ x, y, angle, radius: kind.radius });

export function strokeGiant(
  pointer: Pointer,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): void {
  const { giant } = game;
  if (!giant || giant.time < ENTRANCE_TIME || giant.leaving) return;
  const { juice } = giant.kind;
  const place = placeOf(giant);
  const from = toLocal(place, ax, ay);
  const to = toLocal(place, bx, by);
  pointer.stroke ??= { points: [from], inside: 0 };
  pointer.stroke.points.push(to);
  const inside = lengthOn(smallCopy(giant.kind.whole), from, to);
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
  pointer.stroke = null;
  if (inside < MIN_STROKE) return;
  const line = smoothLine(points);
  if (cutThrough(giant.kind, line)) giant.strokes.push({ points: line, inside });
}

export function explosionButtonPlace(giant: GiantFruit): Circle {
  const { W, H } = view;
  const size = fitScreen(controlSize.large);
  if (isPortrait()) return { x: W / 2, y: H * 0.77, r: size };
  const { radius } = giant.kind;
  const margin = W / 2 - radius;
  return { x: W / 2 + radius + margin * 0.46, y: H * 0.54, r: Math.min(size, margin * 0.33) };
}

const explosionOf = (giant: GiantFruit) => ({
  kind: giant.kind,
  x: giant.x,
  y: giant.y,
  giant: true,
  drawFace: (swollen: number) => drawFace(giant, swollen > 0.55 ? "wow" : "laugh"),
  onBurst: burst,
});

function detonate(giant: GiantFruit): void {
  // The fingers that are still cutting.
  for (const pointer of game.pointers.values()) endStroke(pointer);
  const { strokes } = giant;
  game.giant = null;
  if (!strokes.length) {
    const lines = crackLines([-24, 24], 5, 165);
    freeCuts(giant.cuts);
    const cracks = { cause: "cracks", lines, stageCount: CRACK_STAGES } as const;
    startSwelling(makeSwelling({ ...explosionOf(giant), ...cracks }));
    return;
  }
  strokes.sort((a, b) => b.inside - a.inside);
  sfx.cut(giant.kind);
  const lines = strokes.map((s) => s.points);
  paintStrokes(giant, lines);
  const stages = [giant.cuts];
  startSwelling(makeSwelling({ ...explosionOf(giant), cause: "cut", lines, stages }));
}

/** Between the explosion and the results, in seconds. */
const PAUSE_AFTER_BURST = 2;

function burst({ x, y, kind, lines, pieces }: Swelling): void {
  const { S } = view;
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
    const speed = rand(0.3, 1) * 0.7;
    addConfetti(i % 2 ? star() : heart(), x, y, {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.15,
      life: "long",
      size: "large",
      gravity: 0.35,
      drag: 0.7,
      spin: 6,
    });
  }
  celebrate(Math.min(6, 2 + Math.floor(count / 4)), 0.4, "giant");
  // The pieces have their own pictures.
  freeCanvas(kind.whole);
}

/** Fingers in the middle of a cut, even slow or still: this fruit does not fly away. */
function keepStrokesActive(giant: GiantFruit): void {
  const place = placeOf(giant);
  const copy = smallCopy(giant.kind.whole);
  for (const pointer of game.pointers.values()) {
    if (!pointer.stroke || pointer.stroke.inside < MIN_STROKE) continue;
    if (isOn(copy, toLocal(place, pointer.x, pointer.y))) keepActive(pointer);
  }
}

export function updateGiant(giant: GiantFruit, dt: number): void {
  const { H } = view;
  const { radius } = giant.kind;
  giant.time += dt;
  if (activeStrokes().length) giant.lastTouched = giant.time;
  keepStrokesActive(giant);
  if (giant.leaving) {
    giant.vy += fallSpeed() * dt;
    giant.y += giant.vy * dt;
    if (giant.y > H + radius * 2) {
      game.giant = null;
      game.streak = 0;
      freeGiant(giant);
    }
    return;
  }
  const entrance = progress(giant.time, ENTRANCE_TIME);
  const start = H + radius * 1.6;
  giant.y = start + (giantCenterY() - start) * easeOutBack(entrance);
  if (entrance < 1) return;
  if (!giant.strokes.length && giant.time - giant.lastTouched > PATIENCE) {
    giant.leaving = true;
    giant.vy = -0.2 * H;
  }
}

/* ---------- Drawing ---------- */

/** Does nothing if the strokes are the same as last time. */
function paintStrokes(giant: GiantFruit, lines: Point[][]): void {
  const key = lines.map((line) => line.length).join();
  if (key === giant.paintedCuts) return;
  giant.paintedCuts = key;
  // Only the cuts: their light comes with the explosion.
  paintCuts(giant.cuts, giant.kind, lines).next();
}

export function drawGiant(): void {
  const { giant } = game;
  if (!giant) return;
  const active = activeStrokes();
  const strokes = [
    ...giant.strokes.map((s) => s.points),
    ...active.map((s) => smoothLine(s.points)),
  ];
  const breath = strokes.length ? 0 : 0.018 * Math.sin(game.time * 4);
  g.save();
  g.translate(giant.x, giant.y);
  g.scale(1 + breath, 1 - breath);
  drawCentered(giant.kind.whole, giant.kind.radius * 3);
  drawFace(giant, strokes.length ? "laugh" : "smile");
  paintStrokes(giant, strokes);
  if (strokes.length) drawCutPictures(giant.cuts, giant.kind.radius * 3, 0, 0);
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
const BUTTON_TIME = ENTRANCE_TIME + duration.instant;

export const explosionButton = new Button({
  place: () => {
    const { giant } = game;
    return giant && !giant.leaving && giant.time > BUTTON_TIME ? explosionButtonPlace(giant) : null;
  },
  opacity: () => progress((game.giant?.time ?? 0) - BUTTON_TIME, duration.slow),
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
