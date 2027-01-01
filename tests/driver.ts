import { updateCursor } from "../src/app/cursor.ts";
import { pointerCancel, pointerDown, pointerMove, pointerUp } from "../src/app/input.ts";
import { draw, step } from "../src/app/loop.ts";
import { playButtonPlace, startGame } from "../src/app/play-button.ts";
import { visibleTrail } from "../src/app/trail.ts";
/* Runs inside the page, served by Vite: plays the game faster than real time. */
import { audioStatus } from "../src/engine/audio.ts";
import { drawCentered } from "../src/engine/sprites.ts";
import { canvas, g, view } from "../src/engine/view.ts";
import { skipPlace } from "../src/features/results/skip.ts";
import { explosionButtonPlace, launchGiant } from "../src/features/round/giant.ts";
import { skyBody } from "../src/features/scenery/sun-and-moon.ts";
import { settingsIcon } from "../src/features/settings/icon.ts";
import { panel } from "../src/features/settings/panel.ts";
import { titleLetters } from "../src/features/title/letters.ts";
import { type Point, smoothLine } from "../src/lib/geometry.ts";
import { openCuts } from "../src/world/cutting.ts";
import { difficulty } from "../src/world/difficulty.ts";
import { drawOpenCuts } from "../src/world/explosion/cuts.ts";
import { dropSwellings } from "../src/world/explosion/swelling.ts";
import { sparkPlace } from "../src/world/fireworks.ts";
import { type AnyFruit, FRUITS, ROTTEN, fruitNamed } from "../src/world/fruits/fruits.ts";
import type { FruitName } from "../src/world/fruits/shapes.ts";
import { musicSource, sfx } from "../src/world/sounds.ts";
import { type FlyingFruit, game } from "../src/world/state.ts";

function advance(seconds: number): void {
  for (let i = 0; i < seconds * 60; i++) step(1 / 60);
  draw();
}

function tap(x: number, y: number): void {
  pointerDown(1, x, y);
  pointerUp(1);
}

function stroke(ax: number, ay: number, bx: number, by: number): void {
  pointerDown(2, ax, ay);
  for (let i = 1; i <= 8; i++) pointerMove(2, ax + ((bx - ax) * i) / 8, ay + ((by - ay) * i) / 8);
  pointerUp(2);
}

/** Moves a finger that is down in a straight line, one step for each frame. */
function drag(ax: number, ay: number, bx: number, by: number, frames: number): void {
  for (let i = 1; i <= frames; i++) {
    pointerMove(1, ax + ((bx - ax) * i) / frames, ay + ((by - ay) * i) / frames);
    advance(1 / 60);
  }
}

const stillFruit = (kind: AnyFruit, x: number, y: number): FlyingFruit => ({
  kind,
  x,
  y,
  vx: 0,
  vy: 0,
  gravity: 0,
  angle: 0.5,
  wobble: 0,
  phase: 0,
  blinkOffset: 0,
  blinkEvery: 3,
  dead: false,
});

let swishes = 0;
const { swish } = sfx;
sfx.swish = () => {
  swishes++;
  swish();
};

export const driver = {
  pointerDown,
  pointerMove,
  pointerUp,
  pointerCancel,
  swishes: () => swishes,
  /** One fruit alone, that keeps this speed. Returns its place. */
  flyFruit(y: number, vy: number) {
    startGame();
    Object.assign(game, { countdown: 0, plan: [{ count: 1, rotten: 0, type: "giant" }] });
    const fruit = { ...stillFruit(fruitNamed("orange"), view.W / 2, y), vy };
    game.fruits = [fruit];
    return { x: fruit.x, y, r: fruit.kind.radius };
  },
  /** The cuts that show on the flying fruits while a finger makes them. */
  openCuts: () => game.fruits.flatMap((fruit) => openCuts(fruit)).length,
  /** How many points of the trails show, behind all the fingers. */
  trail: () => [...game.pointers.values()].flatMap((p) => visibleTrail(p, true)).length,
  drag,
  advance,
  audioStatus: () => ({ ...audioStatus(), music: musicSource() !== undefined }),
  /** How alike the music is where it goes back and where it goes back to: 1 is the same. */
  loopLikeness() {
    const source = musicSource();
    if (!source?.buffer || !source.loop) return 0;
    const { buffer, loopStart, loopEnd } = source;
    const data = buffer.getChannelData(0);
    const reach = Math.round(0.2 * buffer.sampleRate);
    const [a, b] = [loopStart, loopEnd].map((time) => {
      const middle = Math.round(time * buffer.sampleRate);
      return data.subarray(middle - reach, middle + reach);
    });
    const product = (p: Float32Array, q: Float32Array) =>
      p.reduce((sum, x, i) => sum + x * q[i], 0);
    return product(a, b) / Math.sqrt(product(a, a) * product(b, b));
  },
  status: () => ({
    phase: game.phase,
    countdown: game.countdown,
    fruits: game.fruits.length,
    pieces: game.pieces.length,
    giant: game.giant !== null,
    swelling: game.swellings.length > 0,
    cuts: game.swellings.filter((swelling) => swelling.cause === "cut").length,
    fingers: game.pointers.size,
    score: game.score,
    moon: game.moon,
    fireworks: game.rockets.length + game.fireworks.length,
    total: game.total,
    mud: game.mud.length,
  }),
  /** From the results, goes on until the first screen is back. Returns what was in the sky. */
  waitForHome() {
    const shapes = new Set<string>();
    let [seconds, dark, rockets] = [0, 0, 0];
    let fireworksByDay = false;
    while (game.phase === "results") {
      step(1 / 60);
      seconds += 1 / 60;
      const inFlight = game.rockets.filter(({ time }) => time > 0);
      rockets += inFlight.filter(({ time }) => time <= 1 / 60).length;
      if (!dark && game.moon === 1) dark = seconds;
      for (const { shape } of inFlight) shapes.add(shape);
      if ((inFlight.length || game.fireworks.length) && game.moon < 1) fireworksByDay = true;
    }
    if (game.fireworks.length) fireworksByDay = true;
    draw();
    return { dark, show: seconds - dark, rockets, shapes: [...shapes], fireworksByDay };
  },
  /** Only the last flower of a perfect round and its hearts, before they leave. */
  planLastFlower() {
    driver.showResults(40, 40);
    game.rockets = game.rockets.filter(({ shape }) => shape === "dahlia" || shape === "heart");
  },
  /** The dots of the flower, and those of each heart, when they are the largest. */
  openLastFlower() {
    for (const rocket of game.rockets) rocket.time = 0;
    advance(4);
    const [flower, ...hearts] = game.fireworks.map((f) =>
      f.sparks.map((spark) => sparkPlace(f, spark, f.time)),
    );
    return { flower, hearts };
  },
  /** For a perfect round: how long the sky has been empty when the first flower opens, in seconds. */
  calmBeforeFlowers() {
    driver.showResults(40, 40);
    let calm = 0;
    while (!game.fireworks.some((f) => f.isBold)) {
      step(1 / 60);
      const isEmpty = !game.fireworks.some((f) => !f.isBold);
      calm = isEmpty ? calm + 1 / 60 : 0;
    }
    return calm;
  },
  skipPlace,
  /** Presses the arrow of the results. */
  skipShow() {
    const { x, y } = skipPlace();
    tap(x, y);
    advance(0.2);
  },
  /** The cursor shown at the current mouse position. */
  cursor() {
    updateCursor();
    return canvas.style.cursor;
  },
  playButton: playButtonPlace,
  sun: skyBody,
  difficulty,
  titleLetters,
  /** Slashes one letter of the title from top to bottom. */
  slashLetter(i: number) {
    const { x, y, r } = titleLetters()[i];
    stroke(x - r * 0.3, y - r * 1.6, x + r * 0.3, y + r * 1.6);
  },
  explosionButton: () => game.giant && explosionButtonPlace(game.giant),
  giantPlace: () => game.giant && { x: game.giant.x, y: game.giant.y, r: game.giant.kind.radius },
  giantCuts: () => ({ name: game.giant?.kind.name, cuts: game.giant?.strokes.length ?? 0 }),
  isPanelOpen: () => panel.open,
  settingsIcon,
  stroke,
  /** Shows the results of a round where this share of the fruits was cut. */
  showResults(score: number, total: number) {
    startGame();
    Object.assign(game, { score, total, countdown: 0, plan: [], fruits: [] });
    advance(0.05);
  },
  tap,
  pressPlay() {
    const { x, y } = playButtonPlace();
    tap(x, y);
  },
  /** Brings a giant fruit and slashes it. Coordinates are relative to its radius. */
  slashGiant(lines: [number, number, number, number][]) {
    startGame();
    Object.assign(game, {
      countdown: 0,
      fruits: [],
      plan: [{ count: 1, rotten: 0, type: "group" }],
    });
    launchGiant();
    advance(1.2);
    if (!game.giant) return;
    const { x, y, kind } = game.giant;
    const r = kind.radius;
    for (const [ax, ay, bx, by] of lines) stroke(x + ax * r, y + ay * r, x + bx * r, y + by * r);
    advance(0.2);
  },
  /** Touches still fruits, one finger tap each, side by side. */
  tapFruits(names: (FruitName | "rotten")[]) {
    startGame();
    Object.assign(game, { countdown: 0, plan: [{ count: 1, rotten: 0, type: "giant" }] });
    game.fruits = names.map((name, i) =>
      stillFruit(
        name === "rotten" ? ROTTEN[0] : fruitNamed(name),
        (view.W * (i + 1)) / (names.length + 1),
        view.H / 2,
      ),
    );
    for (const { x, y } of game.fruits) tap(x, y);
  },
  /** Cuts a still, tilted fruit with a horizontal stroke, `height` radii below its center. */
  cutFruitAt(name: FruitName, height: number, x = view.W / 2) {
    const kind = fruitNamed(name);
    const r = kind.radius;
    const y = view.H / 2;
    game.fruits = [stillFruit(kind, x, y)];
    stroke(x - r * 1.5, y + height * r, x + r * 1.5, y + height * r);
    const swelling = game.swellings[game.swellings.length - 1];
    const before = game.pieces.length;
    const { angle, lines } = swelling;
    const heights = lines[0].map(([a, b]) => (a * Math.sin(angle) + b * Math.cos(angle)) / 100);
    for (let i = 0; i < 60 && game.swellings.includes(swelling); i++) step(1 / 60);
    draw();
    const pieces = game.pieces.slice(before).map((piece) => (piece.y - swelling.y) / r);
    return { cuts: lines.length, heights, pieces: pieces.sort((a, b) => a - b) };
  },
  /** Slashes a still fruit too close to its edge, then through its center. */
  scratchFruit(name: FruitName, height: number) {
    const kind = fruitNamed(name);
    const [x, y, r] = [view.W / 2, view.H / 2, kind.radius];
    game.fruits = [stillFruit(kind, x, y)];
    dropSwellings();
    const slash = (at: number) => stroke(x - r * 1.5, y + at * r, x + r * 1.5, y + at * r);
    slash(height);
    const flying = game.fruits.filter((fruit) => !fruit.dead).length;
    const swelling = game.swellings.length > 0;
    slash(0);
    return { flying, swelling, cutAfter: game.swellings.length === 1 };
  },
  colorAt: (x: number, y: number) =>
    Array.from(
      g.getImageData(Math.round(x * view.D), Math.round(y * view.D), 1, 1).data.slice(0, 3),
    ),
  /** Draws open cuts in all directions and close to the edges, then covers them with a black fruit: what is left is outside. */
  cutPaintOutside() {
    const paint = () => {
      const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
      return sum;
    };
    const lines = Array.from({ length: 24 }, (_, i) => {
      const [cos, sin, far] = [Math.cos(i), Math.sin(i), (i / 23) * 100];
      const at = (d: number): Point => [far * cos - d * sin, far * sin + d * cos];
      return smoothLine([at(-150), at(150)]);
    });
    return FRUITS.map((fruit) => {
      const kind = { ...fruit, radius: Math.min(view.W, view.H) * 0.3 };
      g.save();
      // The canvas of the game is opaque.
      g.fillStyle = "black";
      g.fillRect(0, 0, view.W, view.H);
      g.translate(view.W / 2, view.H / 2);
      drawOpenCuts(kind, lines);
      const all = paint();
      g.filter = "brightness(0)";
      drawCentered(kind.whole, kind.radius * 3);
      g.restore();
      return { name: fruit.name, share: (100 * paint()) / all };
    });
  },
  /** Slashes a flying fruit along a wave, while it rises. Returns the cut, in hundredths of its radius. */
  cutRisingFruit() {
    const kind = fruitNamed("orange");
    const r = kind.radius;
    const fruit = { ...stillFruit(kind, view.W / 2, view.H * 0.6), vy: -r * 3 };
    game.fruits = [fruit];
    const wave = (t: number) => Math.sin(t * Math.PI * 2) * r * 0.35;
    const [left, top] = [fruit.x - r * 1.4, fruit.y - r * 0.4];
    pointerDown(2, left, top);
    for (let i = 1; i <= 20; i++) {
      step(1 / 60);
      pointerMove(2, left + (r * 2.8 * i) / 20, top + wave(i / 20));
    }
    pointerUp(2);
    const { lines } = game.swellings[game.swellings.length - 1];
    advance(0.36);
    return { cut: lines[0], pieces: game.pieces.length };
  },
  startRound() {
    startGame();
    Object.assign(game, { countdown: 0, goFlash: 0 });
  },
  pressExplosion() {
    if (!game.giant) return;
    const { x, y } = explosionButtonPlace(game.giant);
    tap(x, y);
  },
  /** Plays a whole round, slashing a fruit every `reaction` seconds. */
  playRound(level: number, reaction: number) {
    difficulty.level = level;
    game.fruits = [];
    startGame();
    let steps = 0;
    let burstStep = 0;
    while (game.phase === "playing" && steps++ < 12000) {
      step(1 / 60);
      if (game.swellings.some((swelling) => swelling.giant)) burstStep = steps + 1;
      const { giant } = game;
      if (giant && giant.time > 1 && !giant.leaving) {
        const r = giant.kind.radius;
        if (!giant.strokes.length)
          stroke(giant.x - 1.1 * r, giant.y, giant.x + 1.1 * r, giant.y + 5);
        this.pressExplosion();
      }
      if (steps % Math.round(reaction * 60)) continue;
      const fruit = game.fruits.find((f) => f.y < view.H * 0.85 && !f.kind.rotten);
      if (fruit) {
        const r = fruit.kind.radius;
        stroke(fruit.x - r * 1.5, fruit.y - 10, fruit.x + r * 1.5, fruit.y + 14);
      }
    }
    return {
      score: game.score,
      seconds: Math.round(steps / 60),
      /** From the explosion of the giant fruit to the results. */
      pause: (steps - burstStep) / 60,
    };
  },
};

declare global {
  interface Window {
    driver: typeof driver;
    /** Counted by the rotation test. */
    repaints: number;
  }
}
window.driver = driver;
