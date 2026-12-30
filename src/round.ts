import { sfx, stopMusic } from "./audio.ts";
import { chooseDancers } from "./dancers.ts";
import { adjustDifficulty, hardness } from "./difficulty.ts";
import { addRocket, addSprite } from "./effects.ts";
import { type AnyFruit, FRUITS, type Fruit, ROTTEN } from "./fruits.ts";
import { launchGiant, updateGiant } from "./giant.ts";
import { setPlaying } from "./platform.ts";
import { closePanel } from "./settings-panel.ts";
import { heart, star } from "./sprites.ts";
import { type QueuedFruit, type Wave, game } from "./state.ts";
import { TAU, clamp, pick, rand, shuffled } from "./util.ts";
import { isPortrait, view } from "./view.ts";

/* home -> playing (40 fruits: groups, bursts, three giants, one rotten) -> results. Only the green button starts. */

export const FRUITS_PER_ROUND = 40;
export const COUNT_INTERVAL = 0.07;
export const COUNTDOWN_BEAT = 0.95;

const GIANT_WAVE: Wave = { count: 1, rotten: 0, type: "giant" };

/** Splits a round into waves, from small groups to a final burst. */
export function makePlan(hard = hardness()): Wave[] {
  const wave = (count: number, type: Wave["type"] = "group"): Wave => ({ count, rotten: 0, type });
  const lastBurst = 5 + Math.floor(hard * 0.55);
  const middleBurst = 4 + Math.floor(hard * 0.4);
  const largest = 3 + Math.floor(hard / 3);
  // Minus the two opening waves (1 + 2 fruits) and the three giants.
  let left = FRUITS_PER_ROUND - lastBurst - middleBurst - 3 - 3;
  const groups: Wave[] = [];
  while (left > 0) {
    let count = Math.min(left, Math.floor(rand(2, largest + 1)));
    if (left - count === 1) count = left <= largest ? left : count - 1 || 1;
    groups.push(wave(count));
    left -= count;
  }
  groups.sort((a, b) => a.count - b.count);
  const half = Math.ceil(groups.length / 2);
  const plan = [
    wave(1),
    wave(2),
    ...groups.slice(0, half),
    GIANT_WAVE,
    wave(middleBurst, "burst"),
    ...groups.slice(half),
    GIANT_WAVE,
    wave(lastBurst, "burst"),
    GIANT_WAVE,
  ];
  pick(plan.filter((w, i) => i > 1 && w.type !== "giant")).rotten = 1;
  return plan;
}

/** Gravity: each round starts gently, then speeds up until two thirds of the fruits are out. */
export function fallSpeed(): number {
  const { H, S } = view;
  const u = clamp(game.launched / (FRUITS_PER_ROUND * 0.66), 0, 1);
  const slow = 0.33 + 0.014 * hardness();
  const fast = 0.46 + 0.055 * hardness();
  return (slow + (fast - slow) * u) * H * Math.pow(S / H, 0.25);
}

export function startRound(): void {
  setPlaying(true);
  closePanel();
  stopMusic();
  Object.assign(game, {
    phase: "playing",
    phaseTime: 0,
    score: 0,
    cuts: [],
    streak: 0,
    launched: 0,
    plan: makePlan(),
    queue: [],
    waitTime: 0,
    countdown: COUNTDOWN_BEAT * 3 + 0.15,
    countdownDigit: 4,
    goFlash: 0,
    buttonTime: 0,
    partyTime: -99,
    halves: [],
    giant: null,
    swelling: null,
    pieces: [],
    splats: [],
    mud: [],
    rockets: [],
    fireworks: [],
  } satisfies Partial<typeof game>);
}

function endRound(): void {
  setPlaying(false);
  adjustDifficulty(game.score / FRUITS_PER_ROUND);
  for (const mud of game.mud) mud.life = Math.min(mud.life, 0.6);
  game.phase = "results";
  game.phaseTime = 0;
  game.counted = 0;
  game.buttonTime = 0;
  chooseDancers();
  // One short party, then everything calms down.
  game.sunJoy = 24;
  game.partyTime = game.time;
  sfx.party();
  for (let i = 0; i < 5 + Math.ceil(game.score / 6); i++)
    addRocket(i * 0.8, 0.14, 0.86, 0.12, 0.34);
}

export function updateCountdown(dt: number): void {
  const { W, H, S, R } = view;
  game.countdown -= dt;
  const digit = Math.ceil(game.countdown / COUNTDOWN_BEAT);
  if (digit < game.countdownDigit && digit > 0 && digit < 4) {
    game.countdownDigit = digit;
    sfx.countdown(digit);
    for (let i = 0; i < 14; i++) {
      const a = (i * TAU) / 14;
      addSprite(
        i % 2 ? star() : heart(),
        W / 2 + Math.cos(a) * S * 0.2,
        H * 0.5 + Math.sin(a) * S * 0.2,
        {
          vx: Math.cos(a) * rand(0.4, 0.75) * S,
          vy: Math.sin(a) * rand(0.4, 0.75) * S,
          life: rand(0.6, 0.9),
          size: rand(0.3, 0.5) * R,
          gravity: 0.2 * S,
          drag: 1.6,
          spin: rand(-5, 5),
        },
      );
    }
  }
  if (game.countdown <= 0) {
    game.countdown = 0;
    game.goFlash = 0.5;
    game.waitTime = 0.3;
    game.sunJoy = 1.5;
    sfx.go();
  }
}

/** Results: counts the fruits one by one, then shows the button. */
export function updateResults(dt: number): void {
  if (game.buttonTime) game.buttonTime += dt;
  if (game.counted < game.score && game.phaseTime > 0.35 + game.counted * COUNT_INTERVAL) {
    game.counted++;
    sfx.count();
    if (game.counted === game.score) game.buttonTime = 0.001;
  }
  if (!game.score && game.phaseTime > 0.8 && !game.buttonTime) game.buttonTime = 0.001;
}

/* ---------- Launching ---------- */

let bag: Fruit[] = [];

/** Every fruit comes out once before any comes back. */
function nextFruit(): Fruit {
  if (!bag.length) bag = shuffled(FRUITS);
  return bag.pop() ?? pick(FRUITS);
}

function launch({ kind, x, height, vx }: QueuedFruit): void {
  const r = kind.radius;
  const gravity = fallSpeed();
  game.fruits.push({
    kind,
    x,
    y: view.H + r,
    vx,
    vy: -Math.sqrt(2 * gravity * (height + r * 0.4)),
    gravity,
    angle: rand(-0.3, 0.3),
    wobble: rand(1.4, 2.4),
    phase: rand(0, 6),
    blinkOffset: rand(0, 3),
    blinkEvery: rand(1, 3),
    tickle: 0,
    dead: false,
  });
  sfx.launch();
}

function startWave(wave: Wave): void {
  if (wave.type === "giant") {
    game.launched++;
    launchGiant();
    return;
  }
  const { W, H } = view;
  const direction = Math.random() < 0.5 ? 1 : -1;
  game.launched += wave.count;
  const kinds: AnyFruit[] = Array.from({ length: wave.count }, nextFruit);
  for (let i = 0; i < wave.rotten; i++) {
    kinds.splice(Math.floor(Math.random() * (kinds.length + 1)), 0, pick(ROTTEN));
  }
  const n = kinds.length;
  if (wave.type === "burst") {
    sfx.burstWave();
    const gap = Math.max(0.17, 0.33 - 0.016 * hardness());
    kinds.forEach((kind, i) => {
      const u = n > 1 ? i / (n - 1) - 0.5 : 0;
      game.queue.push({
        delay: 0.55 + i * gap,
        kind,
        x: W * (0.5 + direction * u * 0.8),
        height: H * (0.66 + 0.16 * Math.sin(i * 1.9)),
        vx: -direction * u * 0.1 * W,
      });
    });
    return;
  }
  kinds.forEach((kind, i) => {
    const x =
      n === 1 ? rand(0.3, 0.7) * W : W * (0.5 + (i - (n - 1) / 2) * Math.min(0.24, 0.72 / (n - 1)));
    const stagger = isPortrait() ? (i % 3) * 0.1 : (i % 2) * 0.12;
    const height = H * (rand(0.6, 0.7) + stagger);
    game.queue.push({ delay: i * 0.07, kind, x, height, vx: rand(-0.02, 0.02) * W });
  });
}

/** Decides when the next wave comes out. */
export function updateSpawner(dt: number): void {
  const hard = hardness();
  if (game.swelling || game.giant) {
    if (game.giant && !game.swelling) updateGiant(game.giant, dt);
    game.waitTime = Math.min(game.waitTime, 0);
    return;
  }
  if (game.queue.length) {
    game.queue = game.queue.filter((queued) => {
      queued.delay -= dt;
      if (queued.delay > 0) return true;
      launch(queued);
      return false;
    });
    game.waitTime = 0;
    return;
  }
  const allowedInFlight = hard < 2 || game.launched < 4 ? 0 : hard > 7 ? 2 : 1;
  if (game.fruits.length > allowedInFlight) {
    game.waitTime = 0;
    return;
  }
  if (!game.plan.length) {
    if (!game.fruits.length) endRound();
    return;
  }
  game.waitTime += dt;
  if (game.waitTime < 0.6 - 0.03 * hard) return;
  game.waitTime = 0;
  const wave = game.plan.shift();
  if (wave) startWave(wave);
}
