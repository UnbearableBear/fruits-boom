/* Runs inside the page, served by Vite: plays the game faster than real time. */
import { audioStatus } from "../src/audio.ts";
import { difficulty } from "../src/difficulty.ts";
import { explosionButton, launchGiant } from "../src/giant.ts";
import { playButton } from "../src/hud.ts";
import { pointerDown, pointerMove, pointerUp } from "../src/input.ts";
import { draw, step } from "../src/loop.ts";
import { startRound } from "../src/round.ts";
import { game } from "../src/state.ts";
import { view } from "../src/view.ts";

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

export const driver = {
  advance,
  audioStatus,
  status: () => ({
    phase: game.phase,
    countdown: game.countdown,
    fruits: game.fruits.length,
    pieces: game.pieces.length,
    giant: game.giant !== null,
    score: game.score,
  }),
  pressPlay() {
    const { x, y } = playButton();
    tap(x, y);
  },
  /** Brings a giant fruit and slashes it. Coordinates are relative to its radius. */
  slashGiant(lines: [number, number, number, number][]) {
    startRound();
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
  pressExplosion() {
    if (!game.giant) return;
    const { x, y } = explosionButton(game.giant);
    tap(x, y);
  },
  /** Plays a whole round, slashing a fruit every `reaction` seconds. */
  playRound(level: number, reaction: number) {
    difficulty.level = level;
    game.fruits = [];
    startRound();
    let steps = 0;
    while (game.phase === "playing" && steps++ < 12000) {
      step(1 / 60);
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
    return { score: game.score, seconds: Math.round(steps / 60) };
  },
};

declare global {
  interface Window {
    driver: typeof driver;
  }
}
window.driver = driver;
