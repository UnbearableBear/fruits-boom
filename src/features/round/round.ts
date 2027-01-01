import { setPlaying } from "../../engine/platform.ts";
import { isPortrait, view } from "../../engine/view.ts";
import { pick, rand, shuffled } from "../../lib/math.ts";
import {
  adjustDifficulty,
  difficulty,
  fallSpeed,
  fruitsPerRound,
  hardness,
  rottenPerRound,
  scatter,
} from "../../world/difficulty.ts";
import { dropPieces, dropSwellings } from "../../world/explosion/swelling.ts";
import { addRocket } from "../../world/fireworks.ts";
import { type AnyFruit, FRUITS, type Fruit, ROTTEN } from "../../world/fruits/fruits.ts";
import { sfx, stopParty } from "../../world/sounds.ts";
import { PARTY_LENGTH, type QueuedFruit, type Wave, cutShare, game } from "../../world/state.ts";
import { COUNTDOWN_BEAT } from "./countdown.ts";
import { dropGiant, launchGiant, updateGiant } from "./giant.ts";

/* home -> playing (groups and bursts of fruits, some rotten, then a giant) -> results. Only the green button starts. */

/** Splits a round into waves, from small groups to a final burst, then the giant fruit. */
export function makePlan(level = difficulty.level): Wave[] {
  const hard = hardness(level);
  const wave = (count: number, type: Wave["type"] = "group"): Wave => ({ count, rotten: 0, type });
  const lastBurst = 5 + Math.floor(hard * 0.55);
  const middleBurst = 4 + Math.floor(hard * 0.4);
  const largest = 3 + Math.floor(hard / 3);
  // Minus the two opening waves (1 + 2 fruits) and the giant.
  let left = fruitsPerRound(level) - lastBurst - middleBurst - 3 - 1;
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
    wave(middleBurst, "burst"),
    ...groups.slice(half),
    wave(lastBurst, "burst"),
    wave(1, "giant"),
  ];
  // The rotten ones are spread out, and never in the opening waves.
  for (const spoiled of shuffled(plan.slice(2, -1)).slice(0, rottenPerRound(level)))
    spoiled.rotten = 1;
  return plan;
}

export function startRound(): void {
  setPlaying(true);
  stopParty();
  dropSwellings();
  dropPieces();
  const plan = makePlan();
  Object.assign(game, {
    phase: "playing",
    phaseTime: 0,
    score: 0,
    total: plan.reduce((sum, wave) => sum + wave.count, 0),
    streak: 0,
    launched: 0,
    skipped: false,
    // Some can still be falling after a round that was cut short.
    fruits: [],
    plan,
    queue: [],
    waitTime: 0,
    countdown: COUNTDOWN_BEAT * 3 + 0.15,
    goFlash: 0,
    giant: null,
    mud: [],
    rockets: [],
    fireworks: [],
  } satisfies Partial<typeof game>);
}

/** Goes to the results at once. The level stays: the fruits that did not come out were not missed. */
export function quitRound(): void {
  dropGiant();
  Object.assign(game, { countdown: 0, goFlash: 0 } satisfies Partial<typeof game>);
  showResults();
}

/** Brings the giant fruit at once, if it has not come yet. The fruits in the air go on. */
export function skipToGiant(): void {
  const wave = game.plan.find(({ type }) => type === "giant");
  if (!wave) return;
  Object.assign(game, {
    countdown: 0,
    goFlash: 0,
    plan: [],
    queue: [],
    waitTime: 0,
    skipped: true,
  } satisfies Partial<typeof game>);
  startWave(wave);
}

function endRound(): void {
  // The fruits that did not come out were not missed.
  if (!game.skipped) adjustDifficulty(game.score, game.total);
  showResults();
}

function showResults(): void {
  setPlaying(false);
  for (const mud of game.mud) mud.life = Math.min(mud.life, 0.6);
  game.phase = "results";
  game.phaseTime = 0;
  // One short party, then everything calms down.
  game.sunJoy = PARTY_LENGTH;
  sfx.party();
  for (let i = 0; i < 5 + Math.ceil(cutShare() * 7); i++)
    addRocket(i * 0.8, 0.14, 0.86, 0.12, 0.34);
}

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
  // On harder levels, neighbors no longer come out together, nor as high, nor straight up.
  const mess = scatter();
  const places = kinds.map((_, i) => i);
  const order = mess ? shuffled(places) : places;
  const mixedHeight = (height: number) => height + (rand(0.36, 0.86) - height) * mess;
  if (wave.type === "burst") {
    sfx.burstWave();
    const gap = Math.max(0.17, 0.33 - 0.016 * hardness());
    kinds.forEach((kind, i) => {
      const u = n > 1 ? order[i] / (n - 1) - 0.5 : 0;
      game.queue.push({
        delay: 0.55 + i * gap,
        kind,
        x: W * (0.5 + direction * u * 0.8),
        height: H * mixedHeight(0.66 + 0.16 * Math.sin(i * 1.9)),
        vx: (rand(-0.16, 0.16) * mess - direction * u * 0.1) * W,
      });
    });
    return;
  }
  kinds.forEach((kind, i) => {
    const x =
      n === 1 ? rand(0.3, 0.7) * W : W * (0.5 + (i - (n - 1) / 2) * Math.min(0.24, 0.72 / (n - 1)));
    const stagger = isPortrait() ? (i % 3) * 0.1 : (i % 2) * 0.12;
    const height = H * mixedHeight(rand(0.6, 0.7) + stagger);
    const delay = order[i] * (0.07 + rand(0.2, 0.34) * mess);
    game.queue.push({ delay, kind, x, height, vx: rand(-1, 1) * (0.02 + 0.16 * mess) * W });
  });
}

/** Decides when the next wave comes out. */
export function updateSpawner(dt: number): void {
  const hard = hardness();
  if (game.giant) updateGiant(game.giant, dt);
  if (game.giant || game.swellings.some((swelling) => swelling.giant)) return;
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
    // The explosion of the giant fruit makes it negative.
    game.waitTime += dt;
    if (!game.fruits.length && game.waitTime >= 0) endRound();
    return;
  }
  game.waitTime += dt;
  if (game.waitTime < 0.6 - 0.03 * hard) return;
  game.waitTime = 0;
  const wave = game.plan.shift();
  if (wave) startWave(wave);
}
