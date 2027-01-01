import { type Voice, fadeIn, fadeOut, isAllowed, play, stop } from "../engine/audio.ts";
import { rand } from "../lib/math.ts";
import { type AnyFruit } from "./fruits/fruits.ts";
import { type FruitName } from "./fruits/shapes.ts";

/** The music of the first screen. */
let music: Voice | null = null;

/** For the tests. */
export const musicSource = () => music?.source;

export function stopMusic(): void {
  if (music) stop(music);
  music = null;
}

/**
 * The music repeats after 16 bars at 130 beats per minute. Its file has a little more of it on both sides: browsers do
 * not agree on where an MP3 starts, and wherever that is, the end of the loop goes on with its start.
 */
const MUSIC_LOOP = { start: 0.25, end: 0.25 + (16 * 4 * 60) / 130 };

/** Starts the music of the first screen, as soon as sound is allowed. */
export function keepMusicOn(): void {
  if (music || !isAllowed()) return;
  music = fadeIn("finale", 1.5, 0.5, MUSIC_LOOP);
}

const CHOP = ["chop1", "chop2", "chop3"];
const PULP = ["pulp1", "pulp2"];
const CRUNCH = ["crunch1", "crunch2", "crunch3"];
const CRACKLE = ["crackle1", "crackle2"];
const CRUNCHINESS: Partial<Record<FruitName, number>> = {
  apple: 1.35,
  pear: 1.2,
  pineapple: 1,
  lemon: 1.45,
  watermelon: 0.85,
};

export const sfx = {
  swish: () => {
    if (!isAllowed()) return;
    play(["whoosh1", "whoosh2"], 0, rand(0.85, 1.1), 0.3);
  },
  cut: (fruit: AnyFruit) => {
    if (!isAllowed()) return;
    const pitch = 1 / Math.max(0.9, fruit.scale);
    const crunch = CRUNCHINESS[fruit.name];
    play(CHOP, 0, pitch * rand(0.92, 1.08), 0.75);
    if (crunch) play(CRUNCH, 0.015, crunch * rand(0.94, 1.06), 0.8);
    play(PULP, 0.03, pitch * rand(0.85, 1.02), crunch ? 0.4 : 0.75);
  },
  launch: () => {
    play("whoosh1", 0, rand(0.7, 0.85), 0.12);
  },
  yuck: () => {
    play("pulp2", 0, 0.95, 0.7);
    play("splash", 0.03, 0.8, 0.6);
  },
  wipe: () => {
    play("cloth", 0, rand(1.1, 1.4), 0.4);
  },
  burstWave: () => {
    play("drum", 0, 1, 0.4);
  },
  countdown: (digit: number) => {
    play("tap", 0, digit === 1 ? 1.25 : 1, 0.9);
    play("pop3", 0, 0.8, 0.5);
  },
  go: () => {
    play("thud", 0, 1, 0.7);
    play("whoosh1", 0, 0.8, 0.6);
  },
  giantArrives: () => {
    play("thud", 0, 0.8, 0.8);
    play("bounce", 0.35, 0.8, 0.6);
  },
  slit: () => {
    play(PULP, 0, rand(0.6, 0.8), 0.45);
  },
  /** Slowed twigs, while the cracks spread for `duration` seconds. */
  crackle: (duration: number) => {
    if (!isAllowed()) return;
    const snaps = Math.max(2, Math.round(duration * 4.4));
    for (let i = 0; i < snaps; i++)
      play(CRACKLE, (i / snaps) * duration * 0.57, rand(0.5, 0.65), 0.45 + i * 0.08);
  },
  /** A real shot, slowed until it sounds like a cannon, with its long echo cut short. Lighter for a small fruit. */
  explode: (small: boolean) => {
    if (!isAllowed()) return;
    const voice = play("boom", 0, small ? 0.75 : 0.6, small ? 1 : 1.8);
    if (voice) fadeOut(voice, small ? 0.15 : 0.4, small ? 0.1 : 0.25);
  },
  /** The giant fruit: the same cannon, deeper, then slowed thuds that roll away under it. Its own echo is too quiet. */
  explodeGiant: () => {
    if (!isAllowed()) return;
    play("boom", 0, 0.6, 1.8);
    play("boom", 0.03, 0.38, 1.2);
    // Louder than this, they add up and distort.
    play("thud", 0.04, 0.5, 0.7);
    play("thud", 0.45, 0.38, 0.4);
    play("thud", 1, 0.3, 0.2);
  },
  rocket: () => {
    if (!isAllowed()) return;
    play(["whoosh1", "whoosh2"], 0, rand(0.9, 1.3), 0.12);
  },
  /** The cannon again, far away: deeper for a large one. Some crackle softly after a while, in seconds. */
  firework: (size: number, crackleDelay?: number) => {
    if (!isAllowed()) return;
    play("boom", 0, rand(0.9, 1.1) * (0.85 - size), 0.3 + size);
    if (crackleDelay === undefined) return;
    for (let i = 0; i < 4; i++)
      play(CRACKLE, crackleDelay + i * 0.35 + rand(0, 0.2), rand(1.1, 1.5), 0.16 - i * 0.03);
  },
  /** The sun or the moon swells, then its sparks fly out like a small firework. */
  castSparks: () => {
    if (!isAllowed()) return;
    play("whoosh1", 0.15, 0.55, 0.4);
    play("boom", 0.68, 0.75, 0.45);
    play(CRACKLE, 1.1, 1.3, 0.12);
  },
};
